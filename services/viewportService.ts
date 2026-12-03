// Lightweight viewport monitoring for mobile virtual keyboard detection & accessory positioning

export interface ViewportState {
  height: number;
  width: number;
  offsetTop: number;
  offsetLeft: number;
  isKeyboardOpen: boolean;
}

class ViewportService {
  private static instance: ViewportService;
  private baselineHeight: number = typeof window !== 'undefined' ? window.innerHeight : 0;
  private currentState: ViewportState = {
    height: typeof window !== 'undefined' ? (window.visualViewport?.height ?? window.innerHeight) : 0,
    width: typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 0,
    offsetTop: typeof window !== 'undefined' ? (window.visualViewport?.offsetTop ?? 0) : 0,
    offsetLeft: typeof window !== 'undefined' ? (window.visualViewport?.offsetLeft ?? 0) : 0,
    isKeyboardOpen: false,
  };
  private listeners: ((state: ViewportState) => void)[] = [];

  private constructor() {
    if (typeof window !== 'undefined') {
      this.init();
    }
  }

  static getInstance(): ViewportService {
    if (!ViewportService.instance) {
      ViewportService.instance = new ViewportService();
    }
    return ViewportService.instance;
  }

  private init() {
    let rafId: number | null = null;

    const updateState = () => {
      rafId = null;
      const vv = window.visualViewport;
      const height = vv ? vv.height : window.innerHeight;
      const width = vv ? vv.width : window.innerWidth;
      const offsetTop = vv ? vv.offsetTop : 0;
      const offsetLeft = vv ? vv.offsetLeft : 0;

      // Refresh baseline when orientation changes or viewport grows taller
      if (height > this.baselineHeight || Math.abs(width - this.currentState.width) > 100) {
        this.baselineHeight = Math.max(window.innerHeight, height);
      }

      const isMobileWidth = width < 768;
      const heightDelta = this.baselineHeight - height;
      const isKeyboardOpen = isMobileWidth && heightDelta > 130;

      const prev = this.currentState;
      if (
        Math.abs(prev.height - height) < 1 &&
        Math.abs(prev.width - width) < 1 &&
        Math.abs(prev.offsetTop - offsetTop) < 1 &&
        prev.isKeyboardOpen === isKeyboardOpen
      ) {
        return;
      }

      this.currentState = {
        height,
        width,
        offsetTop,
        offsetLeft,
        isKeyboardOpen,
      };
      this.notifyListeners();
    };

    const scheduleUpdate = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateState);
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleUpdate);
      window.visualViewport.addEventListener('scroll', scheduleUpdate);
    }
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('orientationchange', () => {
      setTimeout(() => {
        this.baselineHeight = window.innerHeight;
        scheduleUpdate();
      }, 250);
    });

    updateState();
  }

  private notifyListeners() {
    this.listeners.forEach((listener) => listener(this.currentState));
  }

  getState(): ViewportState {
    return this.currentState;
  }

  subscribe(listener: (state: ViewportState) => void): () => void {
    this.listeners.push(listener);
    listener(this.currentState);
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }
}

export const viewportService = ViewportService.getInstance();
