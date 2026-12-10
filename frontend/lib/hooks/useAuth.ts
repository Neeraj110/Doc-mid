"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { getMe, login, logout, register } from "../api/auth";
import type { User } from "../api/types";

export const AUTH_ME_QUERY_KEY = ["auth", "me"] as const;

export function useAuth(enabled = true) {
  const queryClient = useQueryClient();
  const router = useRouter();

  const meQuery = useQuery<User>({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: getMe,
    enabled,
    retry: false,
    staleTime: 60_000,
  });

  const loginMutation = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      login(email, password),
    onSuccess: (data) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, data.user);
      router.push(data.user.role === "admin" ? "/admin" : "/chat");
    },
  });

  const registerMutation = useMutation({
    mutationFn: ({
      name,
      email,
      password,
    }: {
      name: string;
      email: string;
      password: string;
    }) => register(name, email, password),
    onSuccess: (data) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, data.user);
      router.push("/chat");
    },
  });

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSettled: () => {
      queryClient.clear();
      router.push("/login");
    },
  });

  return {
    user: meQuery.data ?? null,
    isLoading: meQuery.isLoading,
    isError: meQuery.isError,
    refetch: meQuery.refetch,
    login: loginMutation,
    register: registerMutation,
    logout: logoutMutation,
  };
}
