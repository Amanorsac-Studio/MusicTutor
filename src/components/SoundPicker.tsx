import { useEffect, useState } from 'react';
import { Layers, Music2 } from 'lucide-react';
import { Select } from './Select';
import { CLASSIC, listSounds, type SoundInfo } from '../lib/sounds';
import { openUnlock, useFree } from '../lib/license';
import { useStudio } from '../lib/useStudio';

/**
 * What the keys play: one sound, and optionally a second over it.
 *
 * The saved choice is kept even when this build does not carry it, so moving
 * between builds does not lose it; the list just shows the built-in piano as
 * what is playing.
 */
export function SoundPicker() {
  const { settings, updateSettings } = useStudio();
  const free = useFree();
  const [sounds, setSounds] = useState<SoundInfo[]>([]);

  useEffect(() => {
    let live = true;
    void listSounds().then(found => { if (live) setSounds(found); });
    return () => { live = false; };
  }, []);

  // Nothing to choose between in a build that carries no sampled sounds.
  if (!sounds.length) return null;

  const known = (id: string) => sounds.some(sound => sound.id === id);
  const sound = known(settings.sound) ? settings.sound : CLASSIC.id;
  const sampled = sound !== CLASSIC.id;
  const layer = sampled && known(settings.soundLayer) && settings.soundLayer !== sound ? settings.soundLayer : 'none';

  return (
    <>
      <label>
        <Music2 size={16} />
        <span>Sound
          <Select
            label="Sound"
            value={sound}
            onChange={value => updateSettings({
              sound: value,
              // A sound cannot be layered over itself.
              ...(value === settings.soundLayer ? { soundLayer: 'none' } : {}),
            })}
            options={[...sounds, CLASSIC].map(entry => ({ value: entry.id, label: entry.name }))}
          />
        </span>
      </label>
      {sampled && free && (
        <label>
          <Layers size={16} />
          <span>Layer with
            <button type="button" className="subtle-btn" onClick={() => openUnlock('Playing two sounds together is part of the full version.')}>
              Full version only
            </button>
          </span>
        </label>
      )}
      {sampled && !free && (
        <label>
          <Layers size={16} />
          <span>Layer with
            <Select
              label="Layer with"
              value={layer}
              onChange={value => updateSettings({ soundLayer: value })}
              options={[
                { value: 'none', label: 'Nothing' },
                ...sounds.filter(entry => entry.id !== sound).map(entry => ({ value: entry.id, label: entry.name })),
              ]}
            />
            {layer !== 'none' && (
              <input
                className="layer-mix"
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={settings.soundLayerMix}
                aria-label="Layer level"
                title="How loud the second sound is"
                onChange={event => updateSettings({ soundLayerMix: Number(event.target.value) })}
              />
            )}
          </span>
        </label>
      )}
    </>
  );
}
