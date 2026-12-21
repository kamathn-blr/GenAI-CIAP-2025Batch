/**
 * Configurable reference component price catalogue (approximate INR prices).
 * Used to ground Gemini AI estimates and label catalogue-matched components.
 * Prices represent typical Indian student/maker market ranges (approximations, not live quotes).
 */
export const COMPONENT_CATALOGUE = [
  // Microcontrollers & SBCs
  { id: 'mcu-esp32', name: 'ESP32 DevKit V1 (Wi-Fi + BLE)', category: 'Microcontrollers & SBCs', unitPriceInr: 420, domains: ['IoT', 'Electronics', 'Robotics', 'Electrical'], aliases: ['esp32', 'esp32 devkit', 'esp-wroom-32'] },
  { id: 'mcu-esp8266', name: 'NodeMCU ESP8266 Wi-Fi Board', category: 'Microcontrollers & SBCs', unitPriceInr: 260, domains: ['IoT', 'Electronics'], aliases: ['esp8266', 'nodemcu'] },
  { id: 'mcu-arduino-uno', name: 'Arduino Uno R3 (ATmega328P)', category: 'Microcontrollers & SBCs', unitPriceInr: 550, domains: ['Electronics', 'Robotics', 'IoT', 'Electrical'], aliases: ['arduino uno', 'uno r3'] },
  { id: 'mcu-arduino-nano', name: 'Arduino Nano V3', category: 'Microcontrollers & SBCs', unitPriceInr: 290, domains: ['Electronics', 'Robotics'], aliases: ['arduino nano'] },
  { id: 'mcu-rpi-4', name: 'Raspberry Pi 4 Model B (4GB)', category: 'Microcontrollers & SBCs', unitPriceInr: 5800, domains: ['Computer Science', 'Robotics', 'IoT'], aliases: ['raspberry pi 4', 'rpi 4', 'raspberry pi'] },
  { id: 'mcu-rpi-pico', name: 'Raspberry Pi Pico W', category: 'Microcontrollers & SBCs', unitPriceInr: 580, domains: ['IoT', 'Electronics', 'Robotics'], aliases: ['pico w', 'raspberry pi pico'] },
  { id: 'mcu-stm32', name: 'STM32F103C8T6 Blue Pill Board', category: 'Microcontrollers & SBCs', unitPriceInr: 320, domains: ['Electronics', 'Robotics'], aliases: ['stm32', 'blue pill'] },

  // Sensors & Modules
  { id: 'sen-dht22', name: 'DHT22 Temperature & Humidity Sensor', category: 'Sensors & Modules', unitPriceInr: 240, domains: ['IoT', 'Electronics', 'Civil'], aliases: ['dht22', 'dht11'] },
  { id: 'sen-ultrasonic', name: 'HC-SR04 Ultrasonic Distance Sensor', category: 'Sensors & Modules', unitPriceInr: 95, domains: ['Robotics', 'Electronics', 'IoT'], aliases: ['hc-sr04', 'ultrasonic sensor'] },
  { id: 'sen-mpu6050', name: 'MPU6050 6-Axis Gyro & Accelerometer', category: 'Sensors & Modules', unitPriceInr: 180, domains: ['Robotics', 'Electronics', 'Mechanical'], aliases: ['mpu6050', 'imu', 'accelerometer'] },
  { id: 'sen-ir', name: 'IR Obstacle Avoidance Sensor Module', category: 'Sensors & Modules', unitPriceInr: 55, domains: ['Robotics', 'Electronics'], aliases: ['ir sensor', 'line sensor'] },
  { id: 'sen-pir', name: 'HC-SR501 PIR Motion Sensor', category: 'Sensors & Modules', unitPriceInr: 110, domains: ['IoT', 'Electronics'], aliases: ['pir sensor', 'motion sensor'] },
  { id: 'sen-mq135', name: 'MQ-135 Air Quality Gas Sensor', category: 'Sensors & Modules', unitPriceInr: 165, domains: ['IoT', 'Electronics', 'Civil'], aliases: ['mq135', 'mq-135', 'gas sensor'] },
  { id: 'sen-pzem004t', name: 'PZEM-004T AC Energy & Power Meter Module', category: 'Sensors & Modules', unitPriceInr: 850, domains: ['Electrical', 'IoT'], aliases: ['pzem-004t', 'ac energy meter', 'current sensor'] },
  { id: 'sen-acs712', name: 'ACS712 Current Sensor Module (30A)', category: 'Sensors & Modules', unitPriceInr: 175, domains: ['Electrical', 'Electronics', 'IoT'], aliases: ['acs712', 'current sensor'] },
  { id: 'sen-soil', name: 'Capacitive Soil Moisture Sensor v1.2', category: 'Sensors & Modules', unitPriceInr: 130, domains: ['IoT', 'Electronics'], aliases: ['soil moisture sensor'] },
  { id: 'sen-loadcell', name: 'Load Cell 5kg + HX711 Amplifier', category: 'Sensors & Modules', unitPriceInr: 320, domains: ['Mechanical', 'Civil', 'Electronics'], aliases: ['load cell', 'hx711'] },
  { id: 'sen-gps', name: 'NEO-6M GPS Module with Antenna', category: 'Sensors & Modules', unitPriceInr: 450, domains: ['IoT', 'Robotics', 'Electronics'], aliases: ['neo-6m', 'gps module'] },
  { id: 'sen-cam', name: 'ESP32-CAM Wi-Fi + OV2640 Camera Module', category: 'Sensors & Modules', unitPriceInr: 680, domains: ['IoT', 'Computer Science', 'Robotics'], aliases: ['esp32-cam', 'ov2640', 'camera module'] },
  { id: 'sen-lidar', name: 'VL53L0X Time-of-Flight Laser Range Sensor', category: 'Sensors & Modules', unitPriceInr: 290, domains: ['Robotics', 'Electronics'], aliases: ['vl53l0x', 'tof sensor'] },

  // Actuators, Motors & Relays
  { id: 'act-l298n', name: 'L298N Dual H-Bridge Motor Driver', category: 'Actuators & Drivers', unitPriceInr: 160, domains: ['Robotics', 'Electronics', 'Electrical'], aliases: ['l298n', 'motor driver'] },
  { id: 'act-servo-sg90', name: 'SG90 Micro Servo Motor (9g)', category: 'Actuators & Drivers', unitPriceInr: 120, domains: ['Robotics', 'Mechanical', 'Electronics'], aliases: ['sg90', 'micro servo'] },
  { id: 'act-servo-mg996r', name: 'MG996R High Torque Metal Gear Servo', category: 'Actuators & Drivers', unitPriceInr: 360, domains: ['Robotics', 'Mechanical'], aliases: ['mg996r', 'metal gear servo'] },
  { id: 'act-bo-motor', name: 'BO Gear Motor 150RPM + Wheel', category: 'Actuators & Drivers', unitPriceInr: 130, domains: ['Robotics', 'Mechanical'], aliases: ['bo motor', 'dc gear motor'] },
  { id: 'act-nema17', name: 'NEMA 17 Stepper Motor (4.2 kg-cm)', category: 'Actuators & Drivers', unitPriceInr: 950, domains: ['Robotics', 'Mechanical', 'Electrical'], aliases: ['nema 17', 'stepper motor'] },
  { id: 'act-a4988', name: 'A4988 Stepper Motor Driver', category: 'Actuators & Drivers', unitPriceInr: 140, domains: ['Robotics', 'Mechanical', 'Electronics'], aliases: ['a4988', 'stepper driver'] },
  { id: 'act-relay-4ch', name: '4-Channel 5V Optocoupler Relay Module', category: 'Actuators & Drivers', unitPriceInr: 240, domains: ['IoT', 'Electrical', 'Electronics'], aliases: ['4-channel relay', 'relay module'] },
  { id: 'act-pump', name: '12V DC Mini Submersible Water Pump', category: 'Actuators & Drivers', unitPriceInr: 220, domains: ['IoT', 'Mechanical', 'Civil'], aliases: ['water pump', '12v pump'] },

  // Power & Batteries
  { id: 'pwr-18650', name: '18650 Li-Ion Rechargeable Cell (2600mAh)', category: 'Power & Batteries', unitPriceInr: 220, domains: ['Robotics', 'IoT', 'Electronics', 'Electrical'], aliases: ['18650', 'li-ion battery'] },
  { id: 'pwr-bms-2s', name: '2S 18650 Li-Ion BMS Protection Board', category: 'Power & Batteries', unitPriceInr: 110, domains: ['Robotics', 'Electronics', 'Electrical'], aliases: ['2s bms', 'bms'] },
  { id: 'pwr-tp4056', name: 'TP4056 USB-C Li-Ion Charger Module', category: 'Power & Batteries', unitPriceInr: 55, domains: ['IoT', 'Electronics'], aliases: ['tp4056', 'battery charger'] },
  { id: 'pwr-buck', name: 'LM2596 DC-DC Buck Converter Step-Down', category: 'Power & Batteries', unitPriceInr: 95, domains: ['Electronics', 'Robotics', 'Electrical'], aliases: ['lm2596', 'buck converter'] },
  { id: 'pwr-smps-12v', name: '12V 5A Industrial SMPS Power Supply', category: 'Power & Batteries', unitPriceInr: 580, domains: ['Electrical', 'Robotics', 'Mechanical'], aliases: ['12v smps', '12v power supply'] },
  { id: 'pwr-solar-5w', name: '6V/12V 5W Polycrystalline Solar Panel', category: 'Power & Batteries', unitPriceInr: 420, domains: ['Electrical', 'IoT', 'Civil'], aliases: ['solar panel'] },

  // Displays & UI
  { id: 'disp-oled', name: '0.96" I2C OLED Display (128x64 SSD1306)', category: 'Displays & Interfaces', unitPriceInr: 230, domains: ['IoT', 'Electronics', 'Robotics'], aliases: ['oled', 'ssd1306'] },
  { id: 'disp-lcd16x2', name: '16x2 Character LCD with I2C Backpack', category: 'Displays & Interfaces', unitPriceInr: 185, domains: ['Electronics', 'IoT', 'Electrical'], aliases: ['16x2 lcd', 'lcd i2c'] },

  // Mechanical, Structural & Civil Materials
  { id: 'mech-chassis', name: 'Acrylic 2WD/4WD Robot Chassis Kit', category: 'Mechanical & Structural', unitPriceInr: 450, domains: ['Robotics', 'Mechanical'], aliases: ['robot chassis', 'acrylic chassis'] },
  { id: 'mech-alu-extrusion', name: '2020 Aluminum Extrusion Profile (1m)', category: 'Mechanical & Structural', unitPriceInr: 380, domains: ['Mechanical', 'Robotics', 'Civil'], aliases: ['aluminum extrusion', '2020 profile'] },
  { id: 'mech-3dprint', name: 'Custom 3D Printed PLA Enclosure / Brackets (per 100g)', category: 'Mechanical & Structural', unitPriceInr: 350, domains: ['Mechanical', 'Robotics', 'IoT'], aliases: ['3d printed', 'pla enclosure', 'enclosure'] },
  { id: 'civil-pvc-kit', name: 'PVC Pipe, Elbow & Valve Plumbing Kit', category: 'Civil & Structural Materials', unitPriceInr: 650, domains: ['Civil', 'Mechanical'], aliases: ['pvc pipe', 'plumbing kit'] },
  { id: 'civil-concrete-mix', name: 'Cement, Aggregate & Sand Testing Sample Batch', category: 'Civil & Structural Materials', unitPriceInr: 900, domains: ['Civil'], aliases: ['cement', 'concrete mix', 'aggregate'] },

  // Prototyping & Consumables
  { id: 'proto-breadboard', name: '830-Point Solderless Breadboard + Jumper Wires', category: 'Prototyping & Passives', unitPriceInr: 180, domains: ['Electronics', 'IoT', 'Robotics', 'Electrical'], aliases: ['breadboard', 'jumper wires'] },
  { id: 'proto-pcb', name: 'Custom Double-Layer PCB Fabrication (5 pcs)', category: 'Prototyping & Passives', unitPriceInr: 850, domains: ['Electronics', 'IoT', 'Electrical'], aliases: ['custom pcb', 'pcb fabrication'] },
  { id: 'proto-resistor-kit', name: 'Resistor, Capacitor & LED Assortment Kit', category: 'Prototyping & Passives', unitPriceInr: 250, domains: ['Electronics', 'Electrical'], aliases: ['resistor kit', 'passive components'] },

  // Cloud, Compute & Software
  { id: 'cs-cloud-vps', name: 'Cloud Server / VPS Hosting (3 Months Student Tier)', category: 'Cloud & Software Services', unitPriceInr: 1200, domains: ['Computer Science', 'IoT'], aliases: ['vps', 'cloud server', 'aws', 'hosting'] },
  { id: 'cs-gpu-compute', name: 'Cloud GPU Training Credits (Colab Pro / RunPod)', category: 'Cloud & Software Services', unitPriceInr: 950, domains: ['Computer Science'], aliases: ['gpu credits', 'colab', 'cloud gpu'] },
  { id: 'cs-domain-ssl', name: 'Domain Name Registration (1 Year)', category: 'Cloud & Software Services', unitPriceInr: 800, domains: ['Computer Science', 'IoT'], aliases: ['domain name'] },

  // Tools
  { id: 'tool-solder', name: '25W Soldering Iron + Solder Wire + Flux Kit', category: 'Tools & Equipment', unitPriceInr: 450, domains: ['Electronics', 'IoT', 'Robotics', 'Electrical'], aliases: ['soldering iron', 'soldering kit'] },
  { id: 'tool-multimeter', name: 'Digital Multimeter (DT830D / Basic)', category: 'Tools & Equipment', unitPriceInr: 320, domains: ['Electronics', 'Electrical', 'IoT', 'Robotics'], aliases: ['multimeter'] },
  { id: 'tool-gluegun', name: 'Hot Glue Gun + Glue Sticks', category: 'Tools & Equipment', unitPriceInr: 260, domains: ['Robotics', 'Mechanical', 'Civil'], aliases: ['hot glue gun'] },
];

export function getCatalogue({ domain, category } = {}) {
  return COMPONENT_CATALOGUE.filter((item) => {
    if (domain && domain !== 'Other' && !item.domains.includes(domain)) return false;
    if (category && item.category !== category) return false;
    return true;
  });
}

export function findCatalogueMatch(componentName) {
  if (!componentName) return null;
  const normalized = componentName.toLowerCase().trim();
  for (const item of COMPONENT_CATALOGUE) {
    if (item.name.toLowerCase() === normalized) return item;
    if (item.aliases.some((alias) => normalized.includes(alias))) return item;
  }
  return null;
}

export function formatCatalogueForPrompt(domain) {
  const relevant = COMPONENT_CATALOGUE.filter(
    (item) => !domain || domain === 'Other' || item.domains.includes(domain)
  );
  const subset = relevant.length >= 10 ? relevant : COMPONENT_CATALOGUE.slice(0, 25);
  return subset
    .map((item) => `- ${item.name} [${item.category}]: ~₹${item.unitPriceInr}`)
    .join('\n');
}
