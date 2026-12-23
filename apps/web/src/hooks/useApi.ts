/**
 * API hook using TanStack Query for the Adaptive Learning Platform.
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type ApiError } from "../lib/api";

interface UseApiOptions {
  enabled?: boolean;
  refetchInterval?: number | false;
}

/**
 * Hook for fetching data with TanStack Query.
 */
export function useApiQuery<T>(
  key: unknown[],
  endpoint: string,
  options: UseApiOptions = {}
) {
  return useQuery<T, ApiError>({
    queryKey: key,
    queryFn: () => api.get<T>(endpoint),
    enabled: options.enabled,
    refetchInterval: options.refetchInterval,
  });
}

/**
 * Hook for mutations (POST, PUT, DELETE).
 */
export function useApiMutation<T, TBody = void>(
  endpoint: string,
  method: "POST" | "PUT" | "DELETE" = "POST"
) {
  const queryClient = useQueryClient();

  return useMutation<T, ApiError, TBody>({
    mutationFn: (body: TBody) => {
      switch (method) {
        case "POST":
          return api.post<T>(endpoint, body);
        case "PUT":
          return api.put<T>(endpoint, body);
        case "DELETE":
          return api.delete<T>(endpoint);
        default:
          return api.post<T>(endpoint, body);
      }
    },
    onSuccess: () => {
      // Invalidate relevant queries on success
      queryClient.invalidateQueries();
    },
  });
}
