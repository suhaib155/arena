/**
 * The Google basemap in the app's own colours: ivory blocks, white streets,
 * mint parks and pale water, with labels kept and businesses hidden. Real
 * geography only: this recolours what Google draws and adds nothing to it.
 */
export const MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#F3EEDF" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#4C6158" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#FFFDF6" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.land_parcel", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "poi", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "poi.business", stylers: [{ visibility: "off" }] },
  { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#EDE6D3" }] },
  { featureType: "landscape.natural", elementType: "geometry", stylers: [{ color: "#EAF3DF" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#C4EBCB" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#0E5E43" }] },
  { featureType: "poi.sports_complex", elementType: "geometry", stylers: [{ color: "#CDEFD2" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#FFFFFF" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#E5DDC8" }] },
  { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#FFFFFF" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#FFE9AE" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#EBCF85" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#E4DCC8" }] },
  { featureType: "transit", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#A5DFE4" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#2F6F78" }] },
];
