import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusWindow, hubStatusMessage, inHub } from './hub';

const page = window as { ipc?: unknown };

afterEach(() => {
  delete page.ipc;
  vi.restoreAllMocks();
});

describe('Fenster des Hubs', () => {
  it('schickt nur Art und Text und lässt fehlende Angaben weg', () => {
    expect(hubStatusMessage([null, { kind: 'ok', text: 'Verbunden', title: 'x' } as never])).toBe(
      '{"status":[{"kind":"ok","text":"Verbunden"}]}',
    );
  });

  it('holt das Fenster im Browser selbst und im Hub über den Hub nach vorn', () => {
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {});
    expect(inHub()).toBe(false);
    focusWindow();
    expect(focus).toHaveBeenCalledOnce();

    const postMessage = vi.fn();
    page.ipc = { postMessage };
    expect(inHub()).toBe(true);
    focusWindow();
    expect(postMessage).toHaveBeenCalledWith('{"focus":true}');
    expect(focus).toHaveBeenCalledOnce();
  });
});
