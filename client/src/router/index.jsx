import { RouterProvider, createBrowserRouter } from "react-router";
import { HydrateFallback } from "@components/common";
import App from "@components/App";
import Logout from "@components/logout";
import Auth from "@components/features/auth/Auth";
import { actions as a, loaders as l } from "./actions-loaders";

const router = createBrowserRouter([
  {
    id: "root",
    path: "/",
    HydrateFallback,
    children: [
      { index: true, element: <App />, loader: l.app },
      {
        element: <Auth />,
        loader: l.auth,
        shouldRevalidate: () => false,
        children: [
          { path: "login", action: a.login },
          { path: "signup", action: a.signup },
        ],
      },
      { path: "logout", element: <Logout />, HydrateFallback },
    ],
  },
]);

export default function AppRouterProvider() {
  return <RouterProvider router={router} />;
}
