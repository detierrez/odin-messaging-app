import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { logout } from "@lib/auth";
import { HydrateFallback } from "@components/common";

export default function Logout() {
  const navigate = useNavigate();
  const hasStarted = useRef(false);

  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    logout().finally(() => navigate("/login", { replace: true }));
  }, [navigate]);

  return <HydrateFallback />;
}
