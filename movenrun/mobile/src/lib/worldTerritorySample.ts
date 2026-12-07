import type { WorldArea } from "./worldTerritory";

/**
 * Preview areas for the world map: real closed loops from our Delhi road data
 * (OpenStreetMap, credited on the map). Each area is its own captured shape,
 * with no boxes. Replaced by the server's viewport query when it ships.
 */
export const SAMPLE_WORLD_AREAS: readonly WorldArea[] = [
  { id: "okhlavihar", label: "Okhla Vihar", areaKm2: 0.224, slot: 0, box: { minLat: 28.55374, maxLat: 28.55911, minLng: 77.29212, maxLng: 77.29824 }, shape: "M84.3 50.7 L74.8 31.7 L66.3 6.5 L60.8 7.8 L59.2 4.5 L40.2 12.3 L33.8 0 L0 11.4 L3.9 35.2 L6.4 43 L21.9 81.8 L31.9 100 L50.8 92.4 L68.8 89.4 L94.8 90.5 L100 77.7 Z" },
  { id: "zakir", label: "Zakir Nagar", areaKm2: 0.27, slot: 1, box: { minLat: 28.5671, maxLat: 28.57285, minLng: 77.28268, maxLng: 77.28996 }, shape: "M8.8 23.5 L28.4 34.8 L35.2 19.3 L40 21.7 L49.6 0 L85.3 24.5 L82.3 31.7 L99.9 42.8 L94.6 59.3 L100 76 L86 88.7 L87.4 90.8 L78.2 100 L66.3 93.9 L49.3 87.7 L44.9 97.9 L28 90.1 L33.4 74.3 L0.7 59 L4.5 47.7 L0 45.4 Z" },
  { id: "jamia", label: "Jamia", areaKm2: 0.669, slot: 2, box: { minLat: 28.56096, maxLat: 28.56771, minLng: 77.27039, maxLng: 77.28477 }, shape: "M86.2 98.5 L16.9 100 L11.9 75.7 L0 34.7 L4.8 28.3 L7.9 38.2 L24 15.7 L26.8 23.7 L32.9 28.6 L48.7 28.4 L48.1 9.6 L51.1 16.7 L63.5 0 L83.4 16.6 L89 23.7 L93 21.8 L100 27 L82.1 58.5 Z" },
  { id: "nfc", label: "New Friends Colony", areaKm2: 0.187, slot: 3, box: { minLat: 28.56614, maxLat: 28.57106, minLng: 77.26877, maxLng: 77.27578 }, shape: "M5.6 73 L0 58.9 L33.8 28.3 L26.2 15.2 L46.9 0 L67.3 34.1 L86.4 16.1 L100 41.3 L39.5 100 L28.5 86.4 L16.7 99 Z" },
  { id: "lajpat", label: "Lajpat Nagar", areaKm2: 0.23, slot: 4, box: { minLat: 28.56738, maxLat: 28.5728, minLng: 77.23637, maxLng: 77.244 }, shape: "M88.3 19.2 L89 6.5 L74.4 6.8 L71 3.5 L71 0.2 L35.9 1.1 L37.6 13.8 L35.3 15.7 L29.8 31.2 L7.5 18.5 L0 38 L3.5 41.1 L3 42.4 L38.5 63.5 L36.6 70.5 L88.7 100 L100 70.5 L74.6 55.7 Z" },
  { id: "indiagate", label: "India Gate", areaKm2: 0.384, slot: 5, box: { minLat: 28.60954, maxLat: 28.6161, minLng: 77.2276, maxLng: 77.23466 }, shape: "M29.2 8.2 L45 0.6 L59.1 0 L91.6 20.1 L100 31.9 L97.6 72.1 L91.4 82.3 L53.5 100 L39.5 99.4 L8.1 79 L0 67.4 L2.1 31.1 L11 17.1 Z" },
  { id: "lodhi", label: "Lodhi Garden", areaKm2: 0.559, slot: 6, box: { minLat: 28.58969, maxLat: 28.59816, minLng: 77.21476, maxLng: 77.22361 }, shape: "M55.6 93.9 L100 89.3 L96 13.9 L92.8 12.4 L62.9 13.6 L48 0 L23.7 26.8 L32.1 33.5 L0 69.3 L7.5 74.9 L0.5 100 Z" },
  { id: "chandni", label: "Chandni Chowk", areaKm2: 0.257, slot: 7, box: { minLat: 28.64919, maxLat: 28.65567, minLng: 77.22336, maxLng: 77.23033 }, shape: "M100 79.6 L86.1 55.6 L87.5 53.5 L90.5 36.3 L86.9 18.4 L92.7 15.1 L92.4 6 L94.8 0 L81.9 4.3 L65.3 20.7 L63.4 17.1 L60.8 23.8 L41.5 29.2 L34.9 16.7 L14.1 42.3 L0 47.1 L13.9 64.2 L43.8 94.1 L46.6 99.8 Z" },
  { id: "laxmi", label: "Laxmi Nagar", areaKm2: 0.194, slot: 8, box: { minLat: 28.63022, maxLat: 28.6351, minLng: 77.27418, maxLng: 77.2801 }, shape: "M90 40.8 L83.3 30.1 L82.8 20.7 L60.5 19.9 L60 0.4 L43.2 0 L43.1 2.5 L1.4 2 L1.2 18 L11.5 18.2 L11.7 42.2 L0.2 42.2 L0 51.4 L12 52 L11.1 65 L14 64.8 L20.8 84.2 L17.7 85.7 L19.4 90.4 L26.2 95.3 L41.6 100 L70.3 78.9 L100 54.3 Z" },
  { id: "northcampus", label: "North Campus", areaKm2: 0.392, slot: 9, box: { minLat: 28.6861, maxLat: 28.69318, minLng: 77.20591, maxLng: 77.21629 }, shape: "M85.3 55.4 L89 57.5 L100 23.9 L57 0 L47.1 29.9 L43.4 31.8 L22.2 19.8 L0 86.3 L23.6 100 L35.5 65 L62.9 79.1 L77.1 76 L83.1 54.2 Z" },
  { id: "cp", label: "Connaught Place", areaKm2: 0.169, slot: 10, box: { minLat: 28.62988, maxLat: 28.63394, minLng: 77.21674, maxLng: 77.22243 }, shape: "M89.5 3.9 L71.5 14.3 L64.1 4.9 L53.3 0.2 L33 13.1 L16.5 0 L14.8 52 L0 61.8 L20.4 88.7 L25.5 91.6 L48.3 99.8 L53.3 100 L73.5 95.1 L82.1 89.9 L97.2 72.2 L100 66.3 L87.3 56.9 Z" },
];
