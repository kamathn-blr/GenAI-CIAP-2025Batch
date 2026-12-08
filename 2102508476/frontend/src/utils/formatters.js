export function formatInr(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(num));
}

export function formatDate(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DOMAIN_OPTIONS = [
  'Electronics',
  'IoT',
  'Robotics',
  'Mechanical',
  'Civil',
  'Computer Science',
  'Electrical',
  'Other',
];

export const COMPLEXITY_OPTIONS = ['Beginner', 'Intermediate', 'Advanced'];

export const EXAMPLE_PROJECTS = [
  {
    projectName: 'Smart Home Energy Monitor & Automation',
    domain: 'IoT',
    complexity: 'Intermediate',
    budgetInr: 6500,
    projectDescription:
      'An ESP32-based real-time AC power monitoring and 4-channel appliance switching system with OLED status display and mobile dashboard alerts.',
    requirements:
      'ESP32 Wi-Fi microcontroller, AC energy metering sensor (PZEM-004T), 4-channel relay module, 0.96 OLED display, 5V power supply, safety enclosure.',
    expectedFeatures:
      'Live voltage/current/wattage telemetry, over-current cutoff alert, remote relay control over Wi-Fi, daily kWh usage logging.',
  },
  {
    projectName: 'Autonomous Obstacle-Avoiding Rover',
    domain: 'Robotics',
    complexity: 'Beginner',
    budgetInr: 4500,
    projectDescription:
      'A 4WD mobile robot platform using ultrasonic sensing and servo scanning to navigate around indoor obstacles autonomously.',
    requirements:
      'Arduino Uno, HC-SR04 ultrasonic sensor, SG90 micro servo, L298N motor driver, 4x BO gear motors with chassis, 18650 Li-ion battery pack with BMS.',
    expectedFeatures:
      'Continuous distance scanning, smooth differential turning, low-battery LED warning, modular sensor mount.',
  },
  {
    projectName: 'AI Campus Attendance & Smart Gate Kiosk',
    domain: 'Computer Science',
    complexity: 'Advanced',
    budgetInr: 12000,
    projectDescription:
      'Edge-assisted facial recognition and QR badge verification terminal built on Raspberry Pi with cloud synchronization and analytics dashboard.',
    requirements:
      'Raspberry Pi 4 (4GB), camera module, 16x2 I2C LCD or display, cloud VPS hosting, buzzer & status LEDs, 3D printed kiosk enclosure.',
    expectedFeatures:
      'Offline-resilient face/QR verification, automated attendance CSV/API sync, admin audit logs, webhook notifications.',
  },
];
