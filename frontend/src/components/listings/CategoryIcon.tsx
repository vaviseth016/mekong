import {
  Bike,
  Briefcase,
  Building2,
  Car,
  Home,
  Laptop,
  LayoutGrid,
  Package,
  Shirt,
  Smartphone,
  Sofa,
  Tag,
  Wrench,
} from "lucide-react";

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
  if (key.includes("brief") || key.includes("job") || key.includes("service"))
    return <Briefcase {...props} />;
  if (key.includes("wrench") || key.includes("tool")) return <Wrench {...props} />;
  if (key.includes("pack") || key.includes("other")) return <Package {...props} />;
  if (key.includes("grid")) return <LayoutGrid {...props} />;
  return <Tag {...props} />;
}
