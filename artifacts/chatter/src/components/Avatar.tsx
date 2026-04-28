import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";

interface ChatAvatarProps {
  name?: string | null;
  imageUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

const sizes = {
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-sm",
  lg: "w-12 h-12 text-base",
  xl: "w-24 h-24 text-2xl",
};

export function ChatAvatar({ name, imageUrl, size = "md", className }: ChatAvatarProps) {
  return (
    <div
      className={cn(
        "rounded-full bg-primary text-primary-foreground flex items-center justify-center font-medium shrink-0 overflow-hidden uppercase",
        sizes[size],
        className,
      )}
    >
      {imageUrl ? (
        <img src={imageUrl} alt={name ?? ""} className="w-full h-full object-cover" />
      ) : (
        getInitials(name)
      )}
    </div>
  );
}
