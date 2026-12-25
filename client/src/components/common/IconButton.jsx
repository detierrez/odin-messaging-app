import { merge } from "@utils";
import { Loading } from "./Loading";
import s from "./IconButton.module.css";

export default function IconButton({
  src,
  className,
  iconClass,
  variant,
  alt,
  ...props
}) {
  const variants = variant ? variant.split(" ") : [];
  const isLoading = variants.includes("loading");

  return (
    <button
      type="button"
      className={merge(className, s.button, ...variants.map((v) => s[v]))}
      {...props}
    >
      {isLoading ? (
        <Loading className={merge(iconClass, s.img)} />
      ) : (
        <img className={merge(iconClass, s.img)} src={src} alt={alt} />
      )}
    </button>
  );
}
