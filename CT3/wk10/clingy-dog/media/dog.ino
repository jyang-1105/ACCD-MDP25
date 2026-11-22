/*
  Synthetic Relationships — Clingy Dog

  Senses:    taps on a piezo disc
  Locally:   the LED blinks once per tap
  Sends:     records the tap rhythm (until 1.5 s of silence, max 5 s)
             and sends it as ONE message to the feed "dog-rhythm"
             format: "0,300,600,1200" = ms after the first tap
  Responds:  listens to the Meerkat's distance (RichIsland / meerkat)
             30 or more = nothing near -> tail stays still
             closer -> tail wags faster and wider

  Wiring:    piezo  red -> A2 (GPIO34), black -> GND, 1 MOhm between A2 and GND
             servo  brown -> GND, red -> USB (5V), orange -> 33
             LED    onboard, pin 13
*/

#include "AdafruitIO_WiFi.h"
#include <ESP32Servo.h>

// ===== your own WiFi + Adafruit IO account =====
#define WIFI_SSID   "YOUR_WIFI_NAME"
#define WIFI_PASS   "YOUR_WIFI_PASSWORD"
#define IO_USERNAME "camellia1105"
#define IO_KEY      "YOUR_AIO_KEY"
// ===============================================

const int PIEZO_PIN = 34;   // A2 (works while WiFi is on)
const int SERVO_PIN = 33;
const int LED_PIN   = 13;

// ---- numbers I tuned while testing ----
const int TAP_THRESHOLD = 120;              // a peak above this counts as a tap
const unsigned long TAP_GAP      = 200;     // ignore new taps for 200 ms (the disc keeps ringing)
const unsigned long RECORD_TIME  = 5000;    // record for 5 s at most
const unsigned long SILENCE_SEND = 1500;    // send after 1.5 s without a tap
const unsigned long MIN_SEND_GAP = 5000;    // at least 5 s between messages (free plan: 30/min)
const int MAX_TAPS = 30;

AdafruitIO_WiFi io(IO_USERNAME, IO_KEY, WIFI_SSID, WIFI_PASS);
AdafruitIO_Feed *rhythmFeed   = io.feed("dog-rhythm");              // Dog -> Meerkat
AdafruitIO_Feed *distanceFeed = io.feed("meerkat", "RichIsland");   // Meerkat -> Dog (partner's account)

Servo tail;

// recording the rhythm
bool recording = false;
unsigned long recordStart = 0;
unsigned long lastTapTime = 0;
unsigned long lastSendTime = 0;
unsigned long tapTimes[MAX_TAPS];
int tapCount = 0;

unsigned long ledOffAt = 0;
int meerkatCm = -1;   // last distance from the Meerkat (-1 = nothing yet)

// ---------- receive: the Meerkat's distance ----------
void handleDistance(AdafruitIO_Data *data) {
  meerkatCm = data->toInt();
  Serial.print("<- meerkat distance: ");
  Serial.println(meerkatCm);
}

// ---------- sense: read the piezo for 15 ms, keep the peak ----------
int readPiezoPeak() {
  int peak = 0;
  unsigned long start = millis();
  while (millis() - start < 15) {
    int v = analogRead(PIEZO_PIN);
    if (v > peak) peak = v;
  }
  return peak;
}

// ---------- send: pack the rhythm into one message ----------
void sendRhythm() {
  String msg = "";
  for (int i = 0; i < tapCount; i++) {
    if (i > 0) msg += ",";
    msg += String(tapTimes[i]);
  }
  rhythmFeed->save(msg);
  lastSendTime = millis();
  Serial.print("-> rhythm (");
  Serial.print(tapCount);
  Serial.print(" taps): ");
  Serial.println(msg);
}

// ---------- respond: wag the tail based on the Meerkat's distance ----------
void updateTail() {
  // the Meerkat sends 30 when nothing is near
  if (meerkatCm < 0 || meerkatCm >= 30) {
    tail.write(90);               // stay still
    return;
  }
  int cm = constrain(meerkatCm, 3, 29);
  // closer = shorter period (faster) and bigger swing
  float period    = map(cm, 3, 29, 150, 1200);    // ms per wag
  float amplitude = map(cm, 3, 29, 45, 15);       // degrees
  float angle = 90 + amplitude * sin(2 * PI * millis() / period);
  tail.write((int)angle);
}

void setup() {
  Serial.begin(115200);
  delay(500);
  pinMode(LED_PIN, OUTPUT);
  tail.attach(SERVO_PIN, 500, 2400);
  tail.write(90);

  Serial.print("Clingy Dog connecting to Adafruit IO");
  distanceFeed->onMessage(handleDistance);
  io.connect();
  while (io.status() < AIO_CONNECTED) {
    Serial.print(".");
    digitalWrite(LED_PIN, !digitalRead(LED_PIN));  // blink while connecting
    delay(500);
  }
  digitalWrite(LED_PIN, LOW);
  Serial.println();
  Serial.println(io.statusText());
  distanceFeed->get();   // ask for the Meerkat's latest distance
}

void loop() {
  io.run(10);   // only wait 10 ms for messages (the default 100 ms made the Dog miss taps)
  unsigned long now = millis();

  // 1. sense taps
  int peak = readPiezoPeak();
  if (peak > TAP_THRESHOLD && now - lastTapTime > TAP_GAP) {
    lastTapTime = now;

    digitalWrite(LED_PIN, HIGH);   // local reaction: blink
    ledOffAt = now + 80;

    // the first tap starts a recording
    if (!recording && now - lastSendTime > MIN_SEND_GAP) {
      recording = true;
      recordStart = now;
      tapCount = 0;
      Serial.println("[recording...]");
    }
    if (recording && tapCount < MAX_TAPS) {
      tapTimes[tapCount++] = now - recordStart;
    }
    Serial.print("tap! peak=");
    Serial.println(peak);
  }

  // 2. send when the taps stop (or after 5 s)
  if (recording && (now - recordStart > RECORD_TIME || now - lastTapTime > SILENCE_SEND)) {
    recording = false;
    if (tapCount > 0) sendRhythm();
  }

  if (ledOffAt && now > ledOffAt) {
    digitalWrite(LED_PIN, LOW);
    ledOffAt = 0;
  }

  // 3. respond to the Meerkat
  updateTail();
}
