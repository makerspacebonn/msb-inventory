import { useEffect, useState } from "react"
import { fetchCategories } from "@/src/actions/categoryActions"
import { fetchPropertyUsage } from "@/src/actions/propertyActions"
import type { PropertyUsage } from "@/src/lib/itemProperties"

/** What the item form offers to pick from: categories and property names */
export function useItemFormChoices() {
  const [categories, setCategories] = useState<string[]>([])
  const [propertyUsage, setPropertyUsage] = useState<PropertyUsage[]>([])

  useEffect(() => {
    fetchCategories().then(setCategories)
    fetchPropertyUsage().then(setPropertyUsage)
  }, [])

  return { categories, propertyUsage }
}
