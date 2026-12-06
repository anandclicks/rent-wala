"use client";

import { registerListedProperties } from "@/data/properties";

/**
 * Hands the published owner listings to the browser copy of data/properties.js. It wraps the
 * whole page and registers while rendering, so every component below already sees them.
 */
export default function ListedPropertiesBridge({ listings, children }) {
  registerListedProperties(listings);
  return children;
}
