// BlueGuardian AI · Smart Monitoring Kit · Arduino (Uno, Nano)
//
// Μετρά το νερό και γράφει ό,τι βρίσκει μία φορά το δευτερόλεπτο, π.χ. temp:18.4 ph:8.05
// Στην εφαρμογή: Νέα καταγραφή → Από το Smart Monitoring Kit → Με καλώδιο USB.
// Measures the water and writes what it finds once a second, like temp:18.4 ph:8.05
// In the app: New visit → From the Smart Monitoring Kit → With a USB cable.
//
// Βιβλιοθήκες / Libraries: OneWire, DallasTemperature (Εργαλεία → Διαχείριση βιβλιοθηκών / Tools → Manage Libraries)
// Σύνδεση / Wiring
//   DS18B20: κόκκινο (red) → 5V, μαύρο (black) → GND, κίτρινο (yellow) → 2, και αντίσταση (and a resistor) 4,7 kΩ: 2 ↔ 5V
//   Οι άλλοι αισθητήρες / the other sensors: + → 5V, − → GND, έξοδος (output) →
//   pH A0 · αλατότητα / salinity A1 · θολερότητα / turbidity A2 · μικρόφωνο / microphone A4
//   Φωτοαντίσταση / photoresistor: 5V ↔ A3, και αντίσταση (and a resistor) 10 kΩ: A3 ↔ GND

#include <OneWire.h>
#include <DallasTemperature.h>

// Ποιους αισθητήρες έχετε; true: τον έχουμε / Which sensors do you have? true: we have it
const bool HAS_PH = true;
const bool HAS_SALT = false;  // αγωγιμότητας, για θαλασσινό νερό (K=10) / a conductivity sensor for sea water (K=10)
const bool HAS_TURB = false;
const bool HAS_LIGHT = false;
const bool HAS_SOUND = false;

// Ρύθμιση: βάλτε κάθε αισθητήρα σε δύο υγρά που ξέρετε, και γράψτε εδώ τα mV που δείχνει το καθένα.
// Setting up: put each sensor into two liquids that you know, and write here the mV that each of them shows.
const float PH_A = 7.00, PH_A_MV = 1500;    // υγρά ρύθμισης του pH / buffer solutions for pH
const float PH_B = 4.00, PH_B_MV = 2032;
const float SALT_A = 0, SALT_A_MV = 0;      // ‰. Νερό χωρίς αλάτι / water without salt
const float SALT_B = 35, SALT_B_MV = 1800;  // 35 g αλάτι σε 965 g νερό / 35 g of salt in 965 g of water
const float TURB_A = 0, TURB_A_MV = 4200;   // %. Καθαρό νερό / clear water
const float TURB_B = 100, TURB_B_MV = 2500; // νερό με χώμα, που δεν βλέπετε μέσα του / water with soil, that you cannot see through

OneWire wire(2);
DallasTemperature thermometer(&wire);

void setup() {
  Serial.begin(9600);
  thermometer.begin();
  thermometer.setWaitForConversion(false); // μετρά όση ώρα γίνονται τα υπόλοιπα / it measures while the rest goes on
}

void send(const char *name, float value, int digits) {
  Serial.print(name);
  Serial.print(':');
  Serial.print(value, digits);
  Serial.print(' ');
}

// Τα mV ενός αισθητήρα: μέσος όρος 20 μετρήσεων, για να μην πηδάει η τιμή.
// The mV of a sensor: the average of 20 readings, so the number does not jump.
float millivolts(int pin) {
  long sum = 0;
  for (int i = 0; i < 20; i++) {
    sum += analogRead(pin);
    delay(5);
  }
  return sum / 20.0 * 5000 / 1023;
}

// Τι σημαίνουν: η τιμή πάνω στην ευθεία που περνά από τα δύο γνωστά υγρά.
// What they mean: the value on the straight line through the two known liquids.
float means(float mv, float a, float aMv, float b, float bMv) {
  return a + (mv - aMv) * (b - a) / (bMv - aMv);
}

// Το φως και ο ήχος αλλάζουν γρήγορα: στέλνονται πέντε φορές το δευτερόλεπτο.
// Light and sound change fast: they are sent five times a second.
void lightAndSound() {
  int low = 1023, high = 0; // ήχος: πόσο κουνιέται η τιμή του μικροφώνου / sound: how much the microphone's number moves
  for (unsigned long start = millis(); millis() - start < 200;) {
    int now = analogRead(A4);
    low = min(low, now);
    high = max(high, now);
  }
  if (HAS_LIGHT) send("light", analogRead(A3) / 10.23, 0); // %
  if (HAS_SOUND) send("sound", (high - low) / 10.23, 0);   // %
  if (HAS_LIGHT || HAS_SOUND) Serial.println();
}

void loop() {
  thermometer.requestTemperatures();
  for (int i = 0; i < 4; i++) lightAndSound(); // 0,8 s: τόσο θέλει το θερμόμετρο / the thermometer needs that long

  send("temp", thermometer.getTempCByIndex(0), 1); // -127: ο αισθητήρας δεν απαντά / the sensor does not answer
  if (HAS_PH) {
    float mv = millivolts(A0);
    send("ph", means(mv, PH_A, PH_A_MV, PH_B, PH_B_MV), 2);
    send("mv", mv, 0); // τα mv: μόνο για τη ρύθμιση / the mv: only for setting up
  }
  if (HAS_SALT) {
    float mv = millivolts(A1);
    send("salt", means(mv, SALT_A, SALT_A_MV, SALT_B, SALT_B_MV), 1);
    send("mv", mv, 0);
  }
  if (HAS_TURB) {
    float mv = millivolts(A2);
    send("turb", constrain(means(mv, TURB_A, TURB_A_MV, TURB_B, TURB_B_MV), 0, 100), 0);
    send("mv", mv, 0);
  }
  Serial.println();
}
