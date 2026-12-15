type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function createSettingsRepository<T extends object>(
  defaults: () => T,
  validate: (value: unknown) => value is T,
  getStorage: () => SettingsStorage = () => localStorage,
) {
  const key = 'campus-tales:settings';

  return {
    load(): T {
      try {
        const json = getStorage().getItem(key);
        if (json !== null) {
          const value: unknown = JSON.parse(json);
          if (validate(value)) return value;
        }
      } catch {
        // A malformed value or unavailable browser storage should not block startup.
      }
      return defaults();
    },

    save(value: T): boolean {
      try {
        const json = JSON.stringify(value);
        const serialized: unknown = JSON.parse(json);
        if (!validate(serialized)) return false;
        getStorage().setItem(key, json);
        return true;
      } catch {
        return false;
      }
    },
  };
}
