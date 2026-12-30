import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import type {
  ClockVisibility,
  EventVisibility,
  ParticipantRole,
  SceneMood,
  SessionEventPayload,
  SessionEventType,
} from '../domain/session/types.js';

const SCENE_MOOD_VALUES = [
  'prep',
  'infiltration',
  'alert',
  'escape',
] as const satisfies readonly SceneMood[];

const PARTICIPANT_ROLE_VALUES = [
  'gm',
  'player',
] as const satisfies readonly ParticipantRole[];

const CLOCK_VISIBILITY_VALUES = [
  'public',
  'hidden',
] as const satisfies readonly ClockVisibility[];

const SESSION_EVENT_TYPE_VALUES = [
  'dice_roll',
  'clock_updated',
  'scene_changed',
  'system_note',
] as const satisfies readonly SessionEventType[];

const EVENT_VISIBILITY_VALUES = [
  'public',
  'gm_only',
] as const satisfies readonly EventVisibility[];

export const sceneMoodEnum = pgEnum('scene_mood', SCENE_MOOD_VALUES);
export const participantRoleEnum = pgEnum('participant_role', PARTICIPANT_ROLE_VALUES);
export const clockVisibilityEnum = pgEnum('clock_visibility', CLOCK_VISIBILITY_VALUES);
export const sessionEventTypeEnum = pgEnum('session_event_type', SESSION_EVENT_TYPE_VALUES);
export const eventVisibilityEnum = pgEnum('event_visibility', EVENT_VISIBILITY_VALUES);

export const sessions = pgTable('sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  inviteCode: varchar('invite_code', { length: 16 }).notNull().unique(),
  title: text('title').notNull(),
  systemName: text('system_name').notNull(),
  activeSceneId: uuid('active_scene_id').references((): AnyPgColumn => scenes.id, {
    onDelete: 'set null',
  }),
  currentMood: sceneMoodEnum('current_mood').notNull().default('prep'),
  gmSecretHash: text('gm_secret_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const participants = pgTable(
  'participants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    nickname: text('nickname').notNull(),
    role: participantRoleEnum('role').notNull(),
    isOnline: boolean('is_online').notNull().default(false),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('participants_session_id_idx').on(table.sessionId)],
);

export const scenes = pgTable(
  'scenes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    mood: sceneMoodEnum('mood').notNull(),
    audioUrl: text('audio_url'),
    gmNotes: text('gm_notes').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('scenes_session_order_idx').on(table.sessionId, table.sortOrder)],
);

export const clocks = pgTable(
  'clocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    segments: integer('segments').notNull(),
    filled: integer('filled').notNull().default(0),
    visibility: clockVisibilityEnum('visibility').notNull().default('public'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('clocks_session_id_idx').on(table.sessionId),
    check('clocks_segments_valid_check', sql`${table.segments} IN (4, 6, 8)`),
    check(
      'clocks_filled_range_check',
      sql`${table.filled} >= 0 AND ${table.filled} <= ${table.segments}`,
    ),
  ],
);

export const sessionEvents = pgTable(
  'session_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    actorName: text('actor_name').notNull(),
    type: sessionEventTypeEnum('type').notNull(),
    payload: jsonb('payload').$type<SessionEventPayload>().notNull(),
    visibility: eventVisibilityEnum('visibility').notNull().default('public'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('session_events_session_created_idx').on(table.sessionId, table.createdAt),
  ],
);

export const sessionsRelations = relations(sessions, ({ many, one }) => ({
  activeScene: one(scenes, {
    fields: [sessions.activeSceneId],
    references: [scenes.id],
    relationName: 'activeScene',
  }),
  participants: many(participants),
  scenes: many(scenes, { relationName: 'sessionScenes' }),
  clocks: many(clocks),
  events: many(sessionEvents),
}));

export const participantsRelations = relations(participants, ({ one }) => ({
  session: one(sessions, {
    fields: [participants.sessionId],
    references: [sessions.id],
  }),
}));

export const scenesRelations = relations(scenes, ({ one }) => ({
  session: one(sessions, {
    fields: [scenes.sessionId],
    references: [sessions.id],
    relationName: 'sessionScenes',
  }),
}));

export const clocksRelations = relations(clocks, ({ one }) => ({
  session: one(sessions, {
    fields: [clocks.sessionId],
    references: [sessions.id],
  }),
}));

export const sessionEventsRelations = relations(sessionEvents, ({ one }) => ({
  session: one(sessions, {
    fields: [sessionEvents.sessionId],
    references: [sessions.id],
  }),
}));

export type SessionRow = typeof sessions.$inferSelect;
export type NewSessionRow = typeof sessions.$inferInsert;
export type ParticipantRow = typeof participants.$inferSelect;
export type NewParticipantRow = typeof participants.$inferInsert;
export type SceneRow = typeof scenes.$inferSelect;
export type NewSceneRow = typeof scenes.$inferInsert;
export type ClockRow = typeof clocks.$inferSelect;
export type NewClockRow = typeof clocks.$inferInsert;
export type SessionEventRow = typeof sessionEvents.$inferSelect;
export type NewSessionEventRow = typeof sessionEvents.$inferInsert;
