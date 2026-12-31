// Límites de un evento. Los usan el validador, el servicio y el formulario.
export const EVENT_LIMITS = {
  titleMin: 3,
  titleMax: 120,
  descriptionMin: 10,
  descriptionMax: 10000,
  urlMax: 500,
  placeMax: 200,
  contactMax: 200,
  slugTries: 5,
} as const;
