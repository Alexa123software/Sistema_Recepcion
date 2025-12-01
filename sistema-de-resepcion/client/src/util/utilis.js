export function getLocalDateTime() {
  const now = new Date();
  const localDateTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return localDateTime.toISOString().slice(0, 16);
}

// Agrega esta función al archivo utilis.js
export const formatDateTimeForInput = (dateTimeString) => {
  if (!dateTimeString) return '';
  
  try {
    // Convierte la fecha/hora UTC a formato local para el input datetime-local
    const date = new Date(dateTimeString);
    const localDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
    return localDate.toISOString().slice(0, 16);
  } catch (error) {
    console.error('Error formateando fecha:', error);
    return '';
  }
};

export function formatearHoraIngresoUTC(fechaISO) {
  if (!fechaISO) return '';
  const date = new Date(fechaISO);
  
  const year = date.getUTCFullYear();
  const month = (date.getUTCMonth() + 1).toString().padStart(2, '0');
  const day = date.getUTCDate().toString().padStart(2, '0');
  
  let hours = date.getUTCHours();
  const minutes = date.getUTCMinutes().toString().padStart(2, '0');
  
  const ampm = hours >= 12 ? 'pm' : 'am';
  
  hours = hours % 12;
  if (hours === 0) hours = 12;
  
  const formatted = `${year}-${month}-${day}  ${hours}:${minutes} ${ampm}`;
  return formatted;
}

// util/utilis.js - Añade estas funciones
export const formatDateTimeRegister = (dateTimeString) => {
  if (!dateTimeString) return '';
  
  // Para formato ISO: 2025-09-03T07:20:00.000Z → 2025-09-03T07:20
  return dateTimeString.replace(/\.\d{3}Z$/, '').substring(0, 16);
};

export const formatDateTimeForBackend = (inputValue) => {
  if (!inputValue) return null;
  
  // Asegurar que tenga segundos: 2025-09-03T08:00 → 2025-09-03T08:00:00
  return inputValue + ':00';
};

