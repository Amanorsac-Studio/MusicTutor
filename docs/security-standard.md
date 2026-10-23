# Amanorsac Studio — Security Standard

**Version 1.0 (AMS-SEC-001) · October 2026 · Applies to every Amanorsac app, plug-in, website, back end and AI service, paid or free, on every platform.**

This is what a build must get right before it holds a person's account,
their data or their money. It sits beside the Release Standard
(`release-standard.md`), which says how a finished build reaches the
website, the Hub and the buyers; the License Integration Standard
(`license-integration-for-developers.md`), which says how a build checks
its licence; and the Store Submission Standard
(`store-submission-standard.md`), which says what Apple and Google check.
Where one of those already covers something, this file points to it
rather than saying it twice.

The words **MUST** and **MUST NOT** mark requirements. Everything else is
explanation.

**The one rule.** A build does not go to a user, a store or a payment
page until every line of the checklist in §5 is reported pass in
`handoff.md`, under a heading **Security**. A line that fails stops the
release, the same way a missing installer does.

**How to put this in an app repo.** Save this file as
`docs/security-standard.md` beside the Release Standard and add one line
to the repo's `CLAUDE.md`:

```
Security follows docs/security-standard.md. Every change keeps to §2 and §4 of it, and before any release do §5 in order and report every line, pass or fail, in handoff.md.
```

---

## 1. Why this exists

A studio this size does not get a second chance with a leak. One table
left open, one key in a public repo, one comment box that runs a script,
and every buyer's email address is somebody else's, or the payment
account is drained, or the site starts sending visitors elsewhere. None
of these takes a clever attacker. Each is a mistake that is easy to make
in a hurry and easy to spot when someone looks for it.

The nine things below are the ones that catch small studios most often.
Each is the risk, the rule, and the studio's answer, so the next build
does not undo it.

---

## 2. The nine, and the studio's answer to each

| # | What goes wrong | The rule | The studio's answer |
|---|---|---|---|
| SEC-1 | **Untrusted input.** Someone types code, a huge string or the wrong kind of value into a field, a form, an upload or a file the app opens. | Every value that comes from outside the code is checked for shape and size **on the server**. A check in the page or the app is a convenience for the person typing, never the security. | Each field has a stated shape: an email looks like an email, a number is a number between a minimum and a maximum, an id matches its own pattern, and every field has a length cap. A field MUST NOT ban characters a real value needs: names carry apostrophes and song notes carry quotes, and §2 SEC-2 is what makes those harmless. Uploads are capped by size and type on the server. Desktop apps and plug-ins treat presets, projects and audio files as input too: sizes and counts are checked before anything is read, and a damaged file is refused, never trusted. |
| SEC-2 | **SQL injection.** A value is pasted into a query and becomes part of the command. | User data enters a query only as a bound parameter. | Queries go through the Supabase client, its query builder, or an RPC whose arguments are typed parameters. Code MUST NOT build SQL by joining strings or filling a template with input. SQL functions that take text use it as a value, never with `EXECUTE` on a string built from it. The app connects with the least power it needs: the publishable key from a client, an edge function's own key on the server, never an owner role. |
| SEC-3 | **Cross-site scripting.** Something one person typed is shown to another person as page code, and runs in their browser. | Anything that came from a user or from the database is shown as text. | User text reaches the page through `textContent`, or through an HTML string only after every value in it has gone through the page's escape helper (`esc()`). The helper escapes `& < > " '` and every interpolated value uses it, attributes included. Rich text is cleaned with DOMPurify before it is stored and again before it is shown. `eval`, `new Function` and string timers are never used. Frameworks that escape by default (React, Vue, Svelte, SwiftUI, Jetpack Compose) are used as they come, without their raw-HTML escape hatches. Every web page sends a Content Security Policy with `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'` and every script host named. A new app's pages MUST NOT need `'unsafe-inline'` for scripts; §6 lists the one place that still does, and why. |
| SEC-4 | **An open database.** A table anyone can read, a row anyone can change, a file anyone can fetch. | Row Level Security on every table, denying by default, with a policy that lets a person reach only their own rows. Authorization is checked on every request. | Every `create table` is followed in the same script by `enable row level security` and its policies. A table without them does not ship. Being signed in (authentication) is not the same as being allowed (authorization): every read and write checks the row belongs to the caller, usually `auth.uid() = user_id`, and admin actions check `is_admin()` on the server. Private files live in private buckets and leave only through signed links that expire. Passwords are handled only by the auth provider; nothing else stores, logs or emails one. Backups MUST be on before an app takes its first payment, and the plan that provides them is written in `handoff.md` the first time. |
| SEC-5 | **A secret in the wrong place.** A key in a repo, a page, a catalog file, an app bundle or a plug-in binary. | Secret keys live only in server environment variables, Cloudflare secrets or edge-function secrets. | The only Supabase key that ships in a page or a build is the publishable one, and it is safe only because SEC-4 holds. The service-role key, payment secret keys, email and AI provider keys and the licence signing private key MUST NOT appear in any file, repo, page, catalog or build. A build carries only the studio's public key, per the License Integration Standard. `.env` files are in `.gitignore`. A key that ever reached a repo, a chat log or a screenshot is rotated the same day, even if the commit was undone. |
| SEC-6 | **A payment the client says happened.** A page or an app reports "paid" and the server believes it, or sets its own price. | Prices and payment success are decided on the server, from the catalog and the payment provider, never from what the client sends. | A checkout is created on the server from the catalog's price. A purchase is recorded only after the provider confirms it: a webhook whose signature is checked (Paystack's `x-paystack-signature` HMAC, Stripe's signing secret), or a server-side lookup of the transaction by its reference. Recording is idempotent, so a webhook and a lookup that both arrive record one purchase. The studio never sees or stores card numbers; the provider's own page takes them. |
| SEC-7 | **Tracking before consent.** Analytics, ad cookies, pixels or session replay load before the person agreed, or record what they type. | Nothing that tracks a person loads until they agree, where the law asks for agreement, and nothing records keystrokes at all. | The studio's own traffic record is first-party and cookieless, as the privacy policy §2.4 describes. Session replay and keystroke recording are not used (Release Standard §8, row 2). Third-party advertising runs only with the provider's own consent message switched on for visitors in the EEA, the UK and Switzerland, and never on account, checkout or product pages. A new tracking or advertising script loads inside the consent callback, never before it. Each feature collects only what it needs, and how long it is kept is stated in the privacy policy. |
| SEC-8 | **An AI service that does what it is told.** A caller or a user talks the assistant into reading out someone else's data, or into an action it should not take. | Everything a person says or types to an AI service is untrusted input, the same as a form field. | An AI service can reach only the actions on its own allowlist, each checked on the server as SEC-4 checks a request; it never reads another customer's data, whatever it is asked. It says it is an AI at the start of every conversation, and says the call is recorded before recording starts, because some US states need every party's agreement. Card numbers and passwords are cut from transcripts before they are stored. Its keys follow SEC-5. |
| SEC-9 | **A build or an update that is not what the studio shipped.** An installer someone else altered, an update fetched over plain HTTP. | Installers are signed, and updates arrive over HTTPS from the studio's own addresses. | Windows installers are code-signed and Mac builds are signed and notarized. Every network call uses HTTPS. A build fetches updates and installers only through `amanorsac.studio` and its signed download links, never from an address typed into a settings box. Dependencies are kept current, and the package manager's audit shows no high or critical issue at release. |

---

## 3. Paperwork

The studio has one set of legal pages, and every app lives under them.
A new app does not get its own terms or privacy policy; it is added to
the studio's.

- **Terms** are `legal.html`, **privacy** is `privacy.html`, and the
  cookie notice is privacy policy §6. All three are linked from every
  page footer, from the sign-up screen and from every store listing.
- **Every company that touches data is named** in privacy policy §5:
  hosting, database, payments, email, analytics, advertising, AI
  providers. Adding one means adding its line in the same commit
  (Release Standard §8).
- **Account deletion** follows the Store Submission Standard §2 row 3:
  a deletion page that works from a phone browser, linked from every
  account screen.
- **A product that records calls or voices** says so in the privacy
  policy, in plain words, before it ships.
- These pages are the studio's own writing, not legal advice. A lawyer
  reads them before a product adds a new kind of data or a new way to
  pay.

---

## 4. Banned patterns

Any of these in a change fails review, unless the line handles only
constant text written by the developer.

| Pattern | Rule | Use instead |
|---|---|---|
| `innerHTML`, `outerHTML`, `insertAdjacentHTML` with a value that has not been through `esc()` | SEC-3 | `textContent`, `createElement`, or every value through `esc()` |
| `document.write` | SEC-3 | `createElement` |
| `dangerouslySetInnerHTML`, `v-html`, `{@html}` | SEC-3 | The framework's normal rendering, or DOMPurify output |
| `eval(`, `new Function(`, `setTimeout("…")` | SEC-3 | A real function |
| `"select … " + value`, `` `…${value}` `` in SQL, `EXECUTE` on a built string | SEC-2 | Bound parameters, the query builder, or a typed RPC |
| `service_role`, `sk_live_`, `PRIVATE KEY`, a payment or AI secret in client code, a catalog or a build | SEC-5 | A server environment variable or edge-function secret |
| `disable row level security`, a table with no policy | SEC-4 | RLS on, with an owner policy |
| A payment marked successful from a query string or a client message | SEC-6 | A signed webhook or a server-side lookup |
| An analytics or ad script's `init()` before consent | SEC-7 | Load it inside the consent callback |
| `http://` for an API, an update or a download | SEC-9 | `https://` on the studio's own addresses |

---

## 5. The security checklist

Done on the build that will be released, on the day of release. Every
line is reported pass or fail in `handoff.md` under a heading
**Security**; a fail stops the release.

**Input and output**
- [ ] Every field has a shape and a length cap, enforced on the server; uploads capped by size and type on the server
- [ ] Files the app opens are size- and bounds-checked; a damaged file is refused
- [ ] No query built from strings holding input; `' OR 1=1 --` typed into sign-in and search changes nothing
- [ ] No banned pattern from §4 in the diff; `<script>alert(1)</script>` typed into every text box shows as text
- [ ] The Content Security Policy is sent and the page still works with it

**Database and accounts**
- [ ] RLS on every table and bucket; a second test account cannot read or change the first account's rows or files
- [ ] Admin actions refused for a non-admin account, tested
- [ ] Backups on; the plan named in `handoff.md` the first time

**Secrets**
- [ ] A secret scan of the repo and the built files finds nothing; only the publishable key and the studio's public key are present
- [ ] Every new secret is in the server environment, and named in the setup notes without its value

**Payments**
- [ ] Price comes from the catalog on the server; success only from a signed webhook or a server lookup
- [ ] A refused or abandoned payment records nothing and tells the buyer

**Privacy**
- [ ] Nothing tracks before consent; no session replay; a new third-party script is in privacy policy §5
- [ ] Terms, privacy policy and cookie notice linked from the app or page; account deletion reachable

**AI services**
- [ ] The assistant says it is an AI and that the call is recorded, before either matters
- [ ] Asked for another customer's data or an action off its allowlist, it refuses; tested

**Builds**
- [ ] Installers signed (and notarized on Mac); updates and downloads over HTTPS from the studio's addresses
- [ ] Dependency audit shows no high or critical issue

---

## 6. Known exceptions

An exception is written here, with its reason and what would remove it,
or it does not exist.

- **The website's Content Security Policy allows inline scripts**
  (`'unsafe-inline'` in `script-src`). The site's pages carry their own
  scripts inline and Google's advertising code needs it on the blog.
  Every other directive in SEC-3 holds. It is removed when the pages'
  scripts have moved into files and advertising either moves to a
  provider that works with nonces or is dropped.
- **The website builds HTML strings with `innerHTML`.** This is allowed
  by SEC-3 only because every value goes through `esc()`. A new
  `innerHTML` that skips it fails review like any other banned pattern.

---

## 7. Sources

The rules above are the studio's reading of these texts. Before a
release that changes how input, accounts, payments or tracking work,
the current versions are checked at:

- OWASP, Input Validation Cheat Sheet: <https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html>
- OWASP, SQL Injection Prevention Cheat Sheet: <https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html>
- OWASP, Cross Site Scripting Prevention Cheat Sheet: <https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html>
- OWASP, Content Security Policy Cheat Sheet: <https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html>
- OWASP, Top 10 for Large Language Model Applications: <https://genai.owasp.org/llm-top-10/>
- Supabase, Row Level Security: <https://supabase.com/docs/guides/database/postgres/row-level-security>
- Supabase, Database backups: <https://supabase.com/docs/guides/platform/backups>
- Paystack, Webhooks: <https://paystack.com/docs/payments/webhooks/>
- Stripe, Webhooks: <https://docs.stripe.com/webhooks>
- Google, EU user consent policy: <https://www.google.com/about/company/user-consent-policy/>
