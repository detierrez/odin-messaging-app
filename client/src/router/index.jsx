import { RouterProvider, createBrowserRouter } from "react-router";
import { HydrateFallback } from "@components/common";
import App from "@components/App";
import Login from "@components/features/auth/Login";
import { actions as a, loaders as l } from "./actions-loaders";

const router = createBrowserRouter([
  {
    id: "root",
    path: "/",
    HydrateFallback,
    children: [
      { index: true, element: <App />, loader: l.app },
      {
        path: "/login",
        element: <Login />,
        loader: l.login,
        action: a.login,
      },
      { path: "/logout", loader: l.logout },
    ],
  },
]);

export default function AppRouterProvider() {
  return <RouterProvider router={router} />;
}
