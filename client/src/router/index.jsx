import { RouterProvider, createBrowserRouter } from "react-router";
import { HydrateFallback, NotFound } from "@components/common";
import App from "@components/App";
import Auth from "@components/features/auth/Auth";
import { actions as a, loaders as l } from "./actions-loaders";

const router = createBrowserRouter([
  {
    id: "root",
    path: "/",
    // HydrateFallback,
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
      { path: "logout", loader: l.logout },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export default function AppRouterProvider() {
  return <RouterProvider router={router} />;
}
