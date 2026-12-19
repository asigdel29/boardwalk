// Recording of a visit with PostHog: clicks, steps of the game, errors and a small film of the picture. Only visitor.ts loads this file.
import { AnalyticsExtensions, ErrorTrackingExtensions, SessionReplayExtensions } from 'posthog-js/dist/extension-bundles';
import posthog from 'posthog-js/dist/module.slim.no-external';
import 'posthog-js/dist/posthog-recorder';
import type { Hud } from './game';
import { receiver } from './report';

/** Path on this site that leads to PostHog; vercel.json has the other end. */
const ROAD = '/pawn';

/** True if the visitor asked the browser to save data; the recording then has no film. */
const thrifty = Boolean((navigator as { connection?: { saveData?: boolean } }).connection?.saveData);

/** Starts the recording for a visitor, and returns the function that receives the states of the game. */
export function record(key: string, visitor: string): (hud: Hud) => void {
  posthog.init(key, {
    api_host: ROAD,
    ui_host: 'https://us.posthog.com',
    defaults: '2026-08-30',
    // The visitor cookie of the site is the only thing that stays on the device.
    persistence: 'memory',
    bootstrap: { distinctID: visitor },
    person_profiles: 'always',
    // All code comes with the site, so the security policy needs no other source of scripts.
    disable_external_dependency_loading: true,
    capture_exceptions: false,
    __extensionClasses: {
      autocapture: AnalyticsExtensions.autocapture,
      exceptions: ErrorTrackingExtensions.exceptions,
      sessionRecording: SessionReplayExtensions.sessionRecording,
    },
    // A small picture every two seconds shows what happens, and is light enough for a phone.
    session_recording: { captureCanvas: { recordCanvas: !thrifty, canvasFps: 0.5, canvasQuality: '0.1' }, canvasCapture: { resolutionScale: 0.2 } },
  });
  receiver.take = (error) => posthog.captureException(error);

  let before: Hud | null = null;
  return (hud) => {
    if (hud.riding && hud.riding !== before?.riding) posthog.capture('ride started', { ride: hud.riding });
    if (before && hud.captured > before.captured) posthog.capture('pawn captured', { captured: hud.captured });
    if (hud.chess !== null && before?.chess === null) posthog.capture('chess started');
    before = hud;
  };
}
