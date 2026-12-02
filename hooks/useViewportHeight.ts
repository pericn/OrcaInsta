import { useState, useEffect } from 'react';
import { viewportService, ViewportState } from '../services/viewportService';

export const useViewport = (): ViewportState => {
  const [state, setState] = useState<ViewportState>(viewportService.getState());

  useEffect(() => {
    return viewportService.subscribe(setState);
  }, []);

  return state;
};

export const useIsMobileKeyboardOpen = (): boolean => {
  const state = useViewport();
  return state.isKeyboardOpen;
};
