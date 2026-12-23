// Copyright (c) 2026 Code Infinity
// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

/**
 * tina4js — Under-4KB core, reactive framework.
 *
 * Signals + tagged template rendering + web components + routing + API + PWA.
 */

// Core: signals, html renderer, component base
export { signal, computed, effect, batch, isSignal } from './core/signal';
export type { Signal, ReadonlySignal } from './core/signal';
export { html } from './core/html';
export { Tina4Element } from './core/component';
export type { PropType } from './core/component';

// Router
export { route, navigate, router, rawHtml, RawHtml } from './router/router';
export type { RouteParams, RouteHandler, RouteGuard, RouteConfig } from './router/router';

// API
export { api } from './api/fetch';
export type { ApiConfig, ApiResponse, RequestOptions } from './api/fetch';

// PWA
export { pwa } from './pwa/pwa';
export type { PWAConfig } from './pwa/pwa';

// Web Push subscription setup (delivery/VAPID lives in the backend frameworks)
export { push } from './push';
export type { PushClientOptions, PushSubscriptionData } from './push';

// WebSocket
export { ws } from './ws/ws';
export type { SocketStatus, SocketOptions, ManagedSocket } from './ws/ws';

// SSE / NDJSON streaming
export { sse } from './sse/sse';
export type { StreamStatus, StreamOptions, ManagedStream } from './sse/sse';

// AI — typed AiEvent stream (ADR-0060 + ADR-0061) on top of sse.connect()
export { ai } from './ai/ai';
export type {
  AiEvent,
  ContentPart,
  AiMessage,
  AiTool,
  AiToolChoice,
  AiChatOptions,
} from './ai/ai';

// RTC — realtime collaboration client (calls, chat, files) for the realtime() mount
export { rtc, rtcConfig } from './rtc/rtc';
export type {
  RtcConfig,
  CallStatus, CallOptions, CallSession, RemotePeer,
  ChatOptions, ChatSession, ChatMessage,
  FileOptions, UploadResult,
} from './rtc/rtc';

// Persistent signal storage — see STORAGE.md for the must-never-store list
export { persist, clearPersistedKeys } from './storage/persist';
export type { PersistOptions, PersistSerializer, PersistedSignal } from './storage/persist';

// i18n — reactive translations + Intl formatting. The bare t()/setLocale()
// shortcuts and the default singleton live in the tina4js/i18n entry to keep
// the top-level namespace clean; createI18n + the default instance are here.
export { createI18n, i18n } from './i18n/i18n';
export type { I18n, I18nOptions, Messages, LocaleMessages } from './i18n/i18n';
