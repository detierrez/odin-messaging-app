import { arrowLeft } from "@lib/icons";
import { Menu, MenuTitle } from "../shared";
import RequestInput from "./RequestInput";
import RequestsList from "./RequestsList";

export default function RequestsMenu({ onGoBackClick, ...props }) {
  return (
    <Menu {...props}>
      <MenuTitle src={arrowLeft} alt="back" onClick={onGoBackClick}>
        Add friends
      </MenuTitle>

      <RequestInput />
      <RequestsList />
    </Menu>
  );
}
