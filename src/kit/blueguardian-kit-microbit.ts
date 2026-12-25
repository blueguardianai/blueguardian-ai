// BlueGuardian AI · Smart Monitoring Kit · micro:bit
//
// Μετρά το νερό (θερμοκρασία, pH) και στέλνει ό,τι βρίσκει, με USB και με Bluetooth. Το φως το μετρά το ίδιο το micro:bit,
// και το micro:bit V2 και τον ήχο: για αυτά δεν χρειάζεται καμία σύνδεση.
// Στην εφαρμογή: Νέα καταγραφή → Από το Smart Monitoring Kit.
// Measures the water (temperature, pH) and sends what it finds, over USB and over Bluetooth. Light is measured by the
// micro:bit itself, and sound too by a micro:bit V2: they need no wiring at all.
// In the app: New visit → From the Smart Monitoring Kit.
//
// Στο makecode.microbit.org / At makecode.microbit.org
//   1. Νέο έργο → JavaScript, και επικόλληση όλου του αρχείου / New project → JavaScript, and paste this whole file
//   2. Επεκτάσεις / Extensions: bluetooth, και (and) github:bsiever/microbit-dstemp
//   3. Ρυθμίσεις έργου → «No Pairing Required» / Project settings → "No Pairing Required"
//   4. Γράψτε παρακάτω τι συνδέσατε στο P1 και στο P2 / Write below what you connected to P1 and to P2
// Σύνδεση / Wiring
//   DS18B20: κόκκινο (red) → 3V, μαύρο (black) → GND, κίτρινο (yellow) → P0, και αντίσταση (and a resistor) 4,7 kΩ: P0 ↔ 3V
//   Οι άλλοι αισθητήρες / the other sensors: + → 3V, − → GND, έξοδος (output) → P1 ή (or) P2
//   ΠΡΟΣΟΧΗ: το micro:bit αντέχει έως 3,3 V / CAREFUL: it takes up to 3.3 V

// "ph", "salt" (αλατότητα / salinity), "turb" (θολερότητα / turbidity), ή "" για τίποτα / or "" for nothing
const AT_P1: string = ""
const AT_P2: string = ""

// Ρύθμιση: βάλτε κάθε αισθητήρα σε δύο υγρά που ξέρετε, και γράψτε εδώ τα mV που δείχνει το καθένα.
// Setting up: put each sensor into two liquids that you know, and write here the mV that each of them shows.
const PH_A = 7.00, PH_A_MV = 1500 // υγρά ρύθμισης του pH / buffer solutions for pH
const PH_B = 4.00, PH_B_MV = 2032
const SALT_A = 0, SALT_A_MV = 0 // ‰. Νερό χωρίς αλάτι / water without salt
const SALT_B = 35, SALT_B_MV = 1800 // 35 g αλάτι σε 965 g νερό / 35 g of salt in 965 g of water
const TURB_A = 0, TURB_A_MV = 2800 // %. Καθαρό νερό / clear water
const TURB_B = 100, TURB_B_MV = 1600 // νερό με χώμα, που δεν βλέπετε μέσα του / water with soil, that you cannot see through

const V2 = control.hardwareVersion().charAt(0) == "2" // έχει και μικρόφωνο / it has a microphone too

function send(line: string) {
    serial.writeLine(line)
    bluetooth.uartWriteLine(line)
}

// Τα mV ενός αισθητήρα: μέσος όρος 20 μετρήσεων, για να μην πηδάει η τιμή.
// The mV of a sensor: the average of 20 readings, so the number does not jump.
function millivolts(pin: AnalogPin) {
    let sum = 0
    for (let i = 0; i < 20; i++) {
        sum += pins.analogReadPin(pin)
        basic.pause(5)
    }
    return sum / 20 * 3300 / 1023
}

// Τι σημαίνουν: η τιμή πάνω στην ευθεία που περνά από τα δύο γνωστά υγρά.
// What they mean: the value on the straight line through the two known liquids.
function means(mv: number, a: number, aMv: number, b: number, bMv: number) {
    return Math.min(100, Math.max(0, a + (mv - aMv) * (b - a) / (bMv - aMv)))
}

function sendSensor(name: string, pin: AnalogPin) {
    if (name == "") return
    const mv = millivolts(pin)
    let value = means(mv, PH_A, PH_A_MV, PH_B, PH_B_MV)
    if (name == "salt") value = means(mv, SALT_A, SALT_A_MV, SALT_B, SALT_B_MV)
    if (name == "turb") value = means(mv, TURB_A, TURB_A_MV, TURB_B, TURB_B_MV)
    send(name + ":" + Math.roundWithPrecision(value, 2) + " mv:" + Math.round(mv)) // τα mv: μόνο για τη ρύθμιση / the mv: only for setting up
}

bluetooth.startUartService()
basic.showIcon(IconNames.Heart)
basic.forever(function () {
    // Το φως και ο ήχος αλλάζουν γρήγορα: στέλνονται πέντε φορές το δευτερόλεπτο. Από 0 έως 255 → από 0 έως 100%.
    // Light and sound change fast: they are sent five times a second. From 0 to 255 → from 0 to 100%.
    for (let i = 0; i < 4; i++) {
        let loud = 0
        for (let k = 0; k < 10; k++) {
            if (V2) loud = Math.max(loud, input.soundLevel())
            basic.pause(20)
        }
        send("light:" + Math.round(input.lightLevel() / 2.55) + (V2 ? " sound:" + Math.round(loud / 2.55) : ""))
    }
    send("temp:" + Math.roundWithPrecision(dstemp.celsius(DigitalPin.P0), 1))
    sendSensor(AT_P1, AnalogPin.P1)
    sendSensor(AT_P2, AnalogPin.P2)
})
