import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

describe('App sequential progression, keyboard controls, Home analytics, and persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
    HTMLDialogElement.prototype.showModal = vi.fn(function (
      this: HTMLDialogElement,
    ) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    });
  });

  it('navigates Home -> /play, navigates arrows via keyboard arrow keys, and launches with Enter/Space', () => {
    render(<App />);

    expect(screen.getByText('Nodes Completed')).toBeInTheDocument();
    expect(screen.getByText('Arrows Released')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Level 1' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /play level 1/i }));
    expect(window.location.pathname).toBe('/play');

    const canvas = document.querySelector('.board-canvas') as HTMLCanvasElement;
    expect(canvas).not.toBeNull();

    // Navigate spatially using arrow keys on the canvas.
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    const stage = document.querySelector('.board-stage');
    const firstFocused = stage?.getAttribute('data-focused-arrow');
    expect(firstFocused).toBeTruthy();

    fireEvent.keyDown(canvas, { key: 'ArrowDown' });
    const afterDown = stage?.getAttribute('data-focused-arrow');
    expect(afterDown).toBeTruthy();

    // Click Hint to select a guaranteed unblocked arrow, then launch it via Enter.
    fireEvent.click(screen.getByRole('button', { name: /hint/i }));
    const hintedId = stage?.getAttribute('data-hinted-arrow');
    expect(hintedId).toBeTruthy();
    expect(stage?.getAttribute('data-focused-arrow')).toBe(hintedId);

    fireEvent.keyDown(canvas, { key: 'Enter' });
    // If the hinted arrow was armored (2-tap), crack + launch on second Enter.
    if (stage?.getAttribute('data-hinted-arrow') === hintedId) {
      fireEvent.keyDown(canvas, { key: 'Enter' });
    }

    // Releasing advances focus and records progress.
    fireEvent.click(screen.getByRole('button', { name: /back to home/i }));
    expect(window.location.pathname).toBe('/');
    expect(screen.getByText(/1 arrows released/i)).toBeInTheDocument();
  });

  it('persists progress and resumes mid-level session from localStorage after reload', () => {
    const { unmount } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /play level 1/i }));
    const canvas = document.querySelector('.board-canvas') as HTMLCanvasElement;
    const stage = document.querySelector('.board-stage');

    // Use Hint + Spacebar keyup to launch an unblocked arrow.
    fireEvent.click(screen.getByRole('button', { name: /hint/i }));
    const hintedId = stage?.getAttribute('data-hinted-arrow');
    fireEvent.keyDown(canvas, { key: ' ' });
    fireEvent.keyUp(canvas, { key: ' ' });
    if (stage?.getAttribute('data-hinted-arrow') === hintedId) {
      fireEvent.keyDown(canvas, { key: ' ' });
      fireEvent.keyUp(canvas, { key: ' ' });
    }

    fireEvent.click(screen.getByRole('button', { name: /back to home/i }));
    expect(screen.getByRole('button', { name: /continue play/i })).toBeInTheDocument();
    unmount();

    render(<App />);
    expect(screen.getByText(/1 arrows released/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /continue play/i }));
    expect(window.location.pathname).toBe('/play');
  });
});
