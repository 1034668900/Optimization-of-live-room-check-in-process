export function safelyParse(data: string) {
  if (typeof data !== 'string') {
    return data;
  }
  try {
    const tempData = JSON.parse(data);
    if (typeof tempData === 'object' && tempData) {
      return tempData;
    }
    return data;
  } catch {
    return data;
  }
}
