// BlueGuardian AI · Smart Monitoring Kit · micro:bit
//
// Μετρά τη θερμοκρασία του νερού (DS18B20) και το pH, και τα στέλνει μία φορά το δευτερόλεπτο, με USB και με Bluetooth.
// Στην εφαρμογή: Νέα καταγραφή → Από το Smart Monitoring Kit.
// Measures the water's temperature (DS18B20) and pH, and sends them once a second, over USB and over Bluetooth.
// In the app: New visit → From the Smart Monitoring Kit.
//
// Στο makecode.microbit.org / At makecode.microbit.org
//   1. Νέο έργο → JavaScript, και επικόλληση όλου του αρχείου / New project → JavaScript, and paste this whole file
//   2. Επεκτάσεις / Extensions: bluetooth, και (and) github:bsiever/microbit-dstemp
//   3. Ρυθμίσεις έργου → «No Pairing Required» / Project settings → "No Pairing Required"
// Σύνδεση / Wiring
//   DS18B20: κόκκινο (red) → 3V, μαύρο (black) → GND, κίτρινο (yellow) → P0, και αντίσταση (and a resistor) 4,7 kΩ: P0 ↔ 3V
//   pH:      + → 3V, − → GND, έξοδος (output) → P1. ΠΡΟΣΟΧΗ: το micro:bit αντέχει έως 3,3 V / CAREFUL: it takes up to 3.3 V

const HAS_PH = true // χωρίς αισθητήρα pH γράψτε false / without a pH sensor write false

// Ρύθμιση του pH: βάλτε το ηλεκτρόδιο σε δύο υγρά με γνωστό pH και γράψτε εδώ τα mV που δείχνει το καθένα.
// Setting up the pH: put the probe into two liquids of known pH and write here the mV that each of them shows.
const PH_A = 7.00, MV_A = 1500
const PH_B = 4.00, MV_B = 2032

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits

bluetooth.startUartService()
basic.showIcon(IconNames.Heart)
basic.forever(function () {
    const temp = "temp:" + round(dstemp.celsius(DigitalPin.P0), 1)
    serial.writeLine(temp)
    bluetooth.uartWriteLine(temp)

    if (HAS_PH) {
        let sum = 0 // μέσος όρος 20 μετρήσεων, για να μην πηδάει η τιμή / the average of 20, so the number does not jump
        for (let i = 0; i < 20; i++) {
            sum += pins.analogReadPin(AnalogPin.P1)
            basic.pause(10)
        }
        const mv = sum / 20 * 3300 / 1023
        const ph = "ph:" + round(PH_A + (mv - MV_A) * (PH_B - PH_A) / (MV_B - MV_A), 2)
        serial.writeLine(ph + " mv:" + Math.round(mv)) // mv: μόνο για τη ρύθμιση του pH / only for setting up the pH
        bluetooth.uartWriteLine(ph)
    }
    basic.pause(700)
})
