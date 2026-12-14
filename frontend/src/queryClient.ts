import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      refetchIntervalInBackground: false,
      retry: (count, error) => {
        const status = (error as { response?: { status?: number } }).response?.status;
        return count < 1 && (!status || status >= 500);
      },
    },
    mutations: { retry: false },
  },
});
