export type InputAction = 'left' | 'right' | 'jump' | 'slide' | 'powerup' | 'pause';

/**
 * Responsive unified keyboard + mobile touch swipe + double-tap input manager
 * with action buffering and blur-safe state cleanup.
 */
export class InputManager {
  private readonly handlers = new Set<(action: InputAction) => void>();
  private touchStartX = 0;
  private touchStartY = 0;
  private touchActive = false;
  private swipeConsumed = false;
  private lastTapTime = 0;
  private invertHorizontal = false;
  private targetElement: HTMLElement | null = null;
  private enabled = false;

  public setInvertHorizontal(invert: boolean): void {
    this.invertHorizontal = invert;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public onAction(cb: (action: InputAction) => void): () => void {
    this.handlers.add(cb);
    return () => this.handlers.delete(cb);
  }

  public emit(action: InputAction): void {
    let finalAction = action;
    if (this.invertHorizontal) {
      if (action === 'left') finalAction = 'right';
      else if (action === 'right') finalAction = 'left';
    }
    this.handlers.forEach((fn) => fn(finalAction));
  }

  public attach(el: HTMLElement): void {
    this.detach();
    this.targetElement = el;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('blur', this.handleBlur);
    el.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    el.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    el.addEventListener('touchend', this.handleTouchEnd, { passive: true });
  }

  public detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('blur', this.handleBlur);
    if (this.targetElement) {
      this.targetElement.removeEventListener('touchstart', this.handleTouchStart);
      this.targetElement.removeEventListener('touchmove', this.handleTouchMove);
      this.targetElement.removeEventListener('touchend', this.handleTouchEnd);
      this.targetElement = null;
    }
  }

  private handleBlur = (): void => {
    this.touchActive = false;
    this.swipeConsumed = false;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    if (e.repeat) return;

    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        e.preventDefault();
        this.emit('left');
        break;
      case 'ArrowRight':
      case 'KeyD':
        e.preventDefault();
        this.emit('right');
        break;
      case 'ArrowUp':
      case 'KeyW':
      case 'Space':
        e.preventDefault();
        this.emit('jump');
        break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault();
        this.emit('slide');
        break;
      case 'KeyE':
      case 'ShiftLeft':
      case 'ShiftRight':
        e.preventDefault();
        this.emit('powerup');
        break;
      case 'Escape':
      case 'KeyP':
        e.preventDefault();
        this.emit('pause');
        break;
    }
  };

  private handleTouchStart = (e: TouchEvent): void => {
    if (!this.enabled || e.touches.length === 0) return;
    const t = e.touches[0];
    this.touchStartX = t.clientX;
    this.touchStartY = t.clientY;
    this.touchActive = true;
    this.swipeConsumed = false;
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (!this.enabled || !this.touchActive || this.swipeConsumed || e.touches.length === 0) return;
    const t = e.touches[0];
    const dx = t.clientX - this.touchStartX;
    const dy = t.clientY - this.touchStartY;
    const threshold = 26;

    if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
      e.preventDefault();
      this.swipeConsumed = true;
      if (Math.abs(dx) > Math.abs(dy)) {
        this.emit(dx < 0 ? 'left' : 'right');
      } else {
        this.emit(dy < 0 ? 'jump' : 'slide');
      }
    }
  };

  private handleTouchEnd = (): void => {
    if (!this.enabled) return;
    if (this.touchActive && !this.swipeConsumed) {
      const now = performance.now();
      if (now - this.lastTapTime < 280) {
        this.emit('powerup');
        this.lastTapTime = 0;
      } else {
        this.lastTapTime = now;
      }
    }
    this.touchActive = false;
    this.swipeConsumed = false;
  };
}
