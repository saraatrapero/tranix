#!/bin/bash

# Carpeta base de tu proyecto
BASE_DIR="./"

# Map de reemplazos de clases
declare -A map=(
  ["animate__fadeIn"]="animate-fadeIn"
  ["animate__fadeOut"]="animate-fadeOut"
  ["animate__fadeInDown"]="animate-fadeInDown"
  ["animate__fadeInUp"]="animate-fadeInUp"
  ["animate__fadeInLeft"]="animate-fadeInLeft"
  ["animate__fadeInRight"]="animate-fadeInRight"
  ["animate__fadeOutDown"]="animate-fadeOutDown"
  ["animate__fadeOutUp"]="animate-fadeOutUp"
  ["animate__fadeOutLeft"]="animate-fadeOutLeft"
  ["animate__fadeOutRight"]="animate-fadeOutRight"
  ["animate__slideInDown"]="animate-slideInDown"
  ["animate__slideInUp"]="animate-slideInUp"
  ["animate__slideInLeft"]="animate-slideInLeft"
  ["animate__slideInRight"]="animate-slideInRight"
  ["animate__slideOutDown"]="animate-slideOutDown"
  ["animate__slideOutUp"]="animate-slideOutUp"
  ["animate__slideOutLeft"]="animate-slideOutLeft"
  ["animate__slideOutRight"]="animate-slideOutRight"
  ["animate__bounce"]="animate-bounce"
  ["animate__bounceIn"]="animate-bounceIn"
  ["animate__bounceOut"]="animate-bounceOut"
  ["animate__flipInX"]="animate-flipInX"
  ["animate__flipOutX"]="animate-flipOutX"
  ["animate__flipInY"]="animate-flipInY"
  ["animate__flipOutY"]="animate-flipOutY"
  ["animate__zoomIn"]="animate-zoomIn"
  ["animate__zoomOut"]="animate-zoomOut"
  ["animate__zoomInDown"]="animate-zoomInDown"
  ["animate__zoomInUp"]="animate-zoomInUp"
  ["animate__zoomInLeft"]="animate-zoomInLeft"
  ["animate__zoomInRight"]="animate-zoomInRight"
  ["animate__zoomOutDown"]="animate-zoomOutDown"
  ["animate__zoomOutUp"]="animate-zoomOutUp"
  ["animate__zoomOutLeft"]="animate-zoomOutLeft"
  ["animate__zoomOutRight"]="animate-zoomOutRight"
  ["animate__fadeInTopLeft"]="animate-fadeInTopLeft"
  ["animate__fadeInTopRight"]="animate-fadeInTopRight"
  ["animate__fadeInBottomLeft"]="animate-fadeInBottomLeft"
  ["animate__fadeInBottomRight"]="animate-fadeInBottomRight"
)

echo "Reemplazando clases animate__* por animate-*..."

# Reemplazo en archivos JS/TS/JSX/TSX/CSS
for ext in js ts jsx tsx css; do
  for file in $(find $BASE_DIR -type f -name "*.$ext"); do
    for key in "${!map[@]}"; do
      sed -i.bak "s/$key/${map[$key]}/g" "$file"
      rm -f "${file}.bak"
    done
    # Eliminar @import 'tw-animate-css';
    sed -i.bak "/@import 'tw-animate-css';/d" "$file"
    rm -f "${file}.bak"
  done
done

echo "Reemplazo completado. Ahora tu proyecto usa tailwindcss-animate."
