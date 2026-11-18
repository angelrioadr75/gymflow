import { create } from 'zustand';

type ActiveWorkoutState = {
  activeSessionId: string | null;
  setActiveSession: (id: string | null) => void;
};

export const useWorkoutStore = create<ActiveWorkoutState>((set) => ({
  activeSessionId: null,
  setActiveSession: (id) => set({ activeSessionId: id })
}));