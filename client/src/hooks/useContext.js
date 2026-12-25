import { useContext } from "react";
import { ElevationContext, SelectedChatContext } from "@contexts";

export const useSelectedChat = () => useContext(SelectedChatContext);
export const useElevation = () => useContext(ElevationContext);
