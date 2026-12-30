export function showHomeScreenTip(device, standalone) {
  // iPadOS can send a desktop Mac user agent in Safari.
  const iPad = /\biPad\b/.test(device.userAgent)
    || (device.platform === 'MacIntel' && device.maxTouchPoints > 1);
  return iPad && !standalone && !device.standalone;
}
