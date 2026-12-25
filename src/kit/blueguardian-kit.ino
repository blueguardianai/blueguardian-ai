// BlueGuardian AI · Smart Monitoring Kit · Arduino (Uno, Nano)
//
// Μετρά τη θερμοκρασία του νερού (DS18B20) και το pH, και τα γράφει μία φορά το δευτερόλεπτο: temp:18.4 ph:8.05
// Στην εφαρμογή: Νέα καταγραφή → Από το Smart Monitoring Kit → Με καλώδιο USB.
// Measures the water's temperature (DS18B20) and pH, and writes them once a second: temp:18.4 ph:8.05
// In the app: New visit → From the Smart Monitoring Kit → With a USB cable.
//
// Σύνδεση / Wiring
//   DS18B20: κόκκινο (red) → 5V, μαύρο (black) → GND, κίτρινο (yellow) → 2, και αντίσταση (and a resistor) 4,7 kΩ: 2 ↔ 5V
//   pH:      + → 5V, − → GND, έξοδος (output) → A0
// Βιβλιοθήκες / Libraries: OneWire, DallasTemperature (Εργαλεία → Διαχείριση βιβλιοθηκών / Tools → Manage Libraries)

#include <OneWire.h>
#include <DallasTemperature.h>

const int TEMP_PIN = 2;
const int PH_PIN = A0;
const bool HAS_PH = true; // χωρίς αισθητήρα pH γράψτε false / without a pH sensor write false

// Ρύθμιση του pH: βάλτε το ηλεκτρόδιο σε δύο υγρά με γνωστό pH και γράψτε εδώ τα mV που δείχνει το καθένα.
// Setting up the pH: put the probe into two liquids of known pH and write here the mV that each of them shows.
const float PH_A = 7.00, MV_A = 1500;
const float PH_B = 4.00, MV_B = 2032;

OneWire wire(TEMP_PIN);
DallasTemperature thermometer(&wire);

void setup() {
  Serial.begin(9600);
  thermometer.begin();
}

void loop() {
  thermometer.requestTemperatures();
  float temp = thermometer.getTempCByIndex(0); // -127: ο αισθητήρας δεν απαντά / the sensor does not answer

  Serial.print("temp:");
  Serial.print(temp, 1);

  if (HAS_PH) {
    long sum = 0; // μέσος όρος 20 μετρήσεων, για να μην πηδάει η τιμή / the average of 20, so the number does not jump
    for (int i = 0; i < 20; i++) {
      sum += analogRead(PH_PIN);
      delay(10);
    }
    float mv = sum / 20.0 * 5000 / 1023;
    float ph = PH_A + (mv - MV_A) * (PH_B - PH_A) / (MV_B - MV_A);
    Serial.print(" ph:");
    Serial.print(ph, 2);
    Serial.print(" mv:"); // μόνο για τη ρύθμιση του pH / only for setting up the pH
    Serial.print(mv, 0);
  }
  Serial.println();
  delay(100);
}
