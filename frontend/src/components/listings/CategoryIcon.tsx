import {
  Baby,
  Bike,
  Briefcase,
  Building2,
  Car,
  Dumbbell,
  Home,
  Laptop,
  LayoutGrid,
  Package,
  PawPrint,
  Shirt,
  Smartphone,
  Sofa,
  Sparkles,
  Tag,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";

export const CATEGORY_ICON_OPTIONS = [
  "smartphone",
  "laptop",
  "car",
  "building-2",
  "shirt",
  "sofa",
  "utensils",
  "sparkles",
  "baby",
  "paw-print",
  "dumbbell",
  "briefcase",
  "wrench",
  "bike",
  "grid",
] as const;

interface CategoryIconProps {
  icon?: string | null;
  className?: string;
}

export function CategoryIcon({ icon, className = "h-5 w-5" }: CategoryIconProps) {
  const key = (icon || "").toLowerCase();
  const props = { className, strokeWidth: 1.75, "aria-hidden": true as const };

  if (key.includes("car") || key.includes("vehicle")) return <Car {...props} />;
  if (key.includes("bike") || key.includes("moto")) return <Bike {...props} />;
  if (key.includes("phone") || key.includes("mobile")) return <Smartphone {...props} />;
  if (key.includes("laptop") || key.includes("computer") || key.includes("electron"))
    return <Laptop {...props} />;
  if (key.includes("home") || key.includes("house")) return <Home {...props} />;
  if (key.includes("build") || key.includes("estate") || key.includes("land"))
    return <Building2 {...props} />;
  if (key.includes("sofa") || key.includes("furnit")) return <Sofa {...props} />;
  if (key.includes("shirt") || key.includes("fashion") || key.includes("cloth"))
    return <Shirt {...props} />;
  if (key.includes("food") || key.includes("drink") || key.includes("utensil"))
    return <UtensilsCrossed {...props} />;
  if (key.includes("beauty") || key.includes("health") || key.includes("sparkle"))
    return <Sparkles {...props} />;
  if (key.includes("baby") || key.includes("kid")) return <Baby {...props} />;
  if (key.includes("pet") || key.includes("paw") || key.includes("dog") || key.includes("cat"))
    return <PawPrint {...props} />;
  if (key.includes("sport") || key.includes("hobby") || key.includes("gym") || key.includes("dumbbell"))
    return <Dumbbell {...props} />;
  if (key.includes("brief") || key.includes("job") || key.includes("service"))
    return <Briefcase {...props} />;
  if (key.includes("wrench") || key.includes("tool")) return <Wrench {...props} />;
  if (key.includes("pack") || key.includes("other")) return <Package {...props} />;
  if (key.includes("grid")) return <LayoutGrid {...props} />;
  return <Tag {...props} />;
}
