import { eq } from 'drizzle-orm';
import { db } from '../db';
import { systemSettings } from '../db/schema';

export interface SystemBroadcast {
  enabled: boolean;
  message: string;
  tone: 'info' | 'warning' | 'success';
}

export interface SystemFeatureFlags {
  focusTimer: boolean;
  dailyHabits: boolean;
  publicSharing: boolean;
  docsToKanban: boolean;
  registration: boolean;
}

export interface SystemConfigPayload {
  broadcast: SystemBroadcast;
  featureFlags: SystemFeatureFlags;
}

export const DEFAULT_BROADCAST: SystemBroadcast = {
  enabled: false,
  message: '',
  tone: 'info'
};

export const DEFAULT_FEATURE_FLAGS: SystemFeatureFlags = {
  focusTimer: true,
  dailyHabits: true,
  publicSharing: true,
  docsToKanban: true,
  registration: true
};

export async function getSystemConfig(): Promise<SystemConfigPayload> {
  try {
    const rows = await db.select().from(systemSettings);
    const map = new Map(rows.map((r) => [r.key, r.value]));
    return {
      broadcast: {
        ...DEFAULT_BROADCAST,
        ...((map.get('broadcast') as Partial<SystemBroadcast>) || {})
      },
      featureFlags: {
        ...DEFAULT_FEATURE_FLAGS,
        ...((map.get('feature_flags') as Partial<SystemFeatureFlags>) || {})
      }
    };
  } catch {
    return {
      broadcast: DEFAULT_BROADCAST,
      featureFlags: DEFAULT_FEATURE_FLAGS
    };
  }
}

export async function saveSystemConfig(payload: Partial<SystemConfigPayload>): Promise<SystemConfigPayload> {
  const current = await getSystemConfig();
  const now = Date.now();

  if (payload.broadcast) {
    const nextBroadcast: SystemBroadcast = {
      enabled: Boolean(payload.broadcast.enabled),
      message: String(payload.broadcast.message || '').trim(),
      tone:
        payload.broadcast.tone === 'warning' || payload.broadcast.tone === 'success'
          ? payload.broadcast.tone
          : 'info'
    };
    await db
      .insert(systemSettings)
      .values({ key: 'broadcast', value: nextBroadcast as unknown as Record<string, unknown>, updatedAt: now })
      .onDuplicateKeyUpdate({
        set: { value: nextBroadcast as unknown as Record<string, unknown>, updatedAt: now }
      });
    current.broadcast = nextBroadcast;
  }

  if (payload.featureFlags) {
    const nextFlags: SystemFeatureFlags = {
      focusTimer: payload.featureFlags.focusTimer ?? current.featureFlags.focusTimer,
      dailyHabits: payload.featureFlags.dailyHabits ?? current.featureFlags.dailyHabits,
      publicSharing: payload.featureFlags.publicSharing ?? current.featureFlags.publicSharing,
      docsToKanban: payload.featureFlags.docsToKanban ?? current.featureFlags.docsToKanban,
      registration: payload.featureFlags.registration ?? current.featureFlags.registration
    };
    await db
      .insert(systemSettings)
      .values({ key: 'feature_flags', value: nextFlags as unknown as Record<string, unknown>, updatedAt: now })
      .onDuplicateKeyUpdate({
        set: { value: nextFlags as unknown as Record<string, unknown>, updatedAt: now }
      });
    current.featureFlags = nextFlags;
  }

  return current;
}
