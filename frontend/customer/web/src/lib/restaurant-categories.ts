import {
  MdBakeryDining,
  MdFastfood,
  MdIcecream,
  MdLocalCafe,
  MdLocalPizza,
  MdSetMeal,
} from "react-icons/md";

export const restaurantCategories = [
  { key: "pizza", Icon: MdLocalPizza, names: ["pizza", "بيتزا"] },
  { key: "burgers", Icon: MdFastfood, names: ["burgers", "burger", "برجر"] },
  {
    key: "seafood",
    Icon: MdSetMeal,
    names: ["seafood", "مأكولات بحرية"],
  },
  { key: "bakery", Icon: MdBakeryDining, names: ["bakery", "مخبوزات"] },
  { key: "desserts", Icon: MdIcecream, names: ["desserts", "حلويات"] },
  { key: "drinks", Icon: MdLocalCafe, names: ["drinks", "مشروبات"] },
] as const;

export type RestaurantCategoryKey =
  (typeof restaurantCategories)[number]["key"];
