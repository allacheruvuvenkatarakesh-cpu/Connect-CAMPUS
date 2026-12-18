# Phase 9 — Hardware status and missing information

## Current status: NOT connected to the physical LED board

| Item | Status |
|---|---|
| Physical scrolling LED board | **Not addressed by CampusConnect.** No command has been sent to it. |
| Controller manufacturer | **Unconfirmed.** The App Store lists *LedArt-Lite*'s developer as Shenzhen Huidu Technology, which makes LED control cards, so the controller is *probably* a Huidu card. That is a hint, not a fact: it must be read from the controller label. |
| Controller model / firmware | Unknown |
| Controller IP address / network | Unknown. LedArt Lite works over Wi-Fi, but it is not known whether the phone joins the board's own hotspot or the campus Wi-Fi. |
| Documented interface for other software (SDK / API) | **Unknown.** A phone app working does **not** mean other software may control the board. No public, documented network API or SDK for these cards was confirmed during development. |
| Display confirmation | Unknown. Most controllers cannot report what is physically displayed. |
| Gateway agent | Built and tested with the **MOCK adapter** only. |
| Physical hardware tests | **None performed.** |

## What is needed before real controller communication can be built

Record everything in **LED Operations → screen → Hardware discovery**, which also shows what is still missing.

1. **Controller model and manufacturer** from the label on the controller card (for example a code like `HD-…`). Ask the electrician, installer or supplier to photograph it. **Do not open an energised cabinet or touch terminals yourself.**
2. **Firmware version and device ID**, from the LedArt Lite device information pages.
3. **Screen parameters** from LedArt Lite: width × height in pixels, and single or dual colour.
4. **Network:** does the phone connect to the board's own Wi-Fi hotspot, or to the campus Wi-Fi? If it's campus Wi-Fi, the **IP address** should come from the network administrator (with authorisation, and **no network scanning**).
5. **From the manufacturer or supplier, in writing:** does this exact model have a documented **SDK or network API** that third-party software may use to send text? Get the **document**, its **licence terms**, the protocol/port, the authentication method, and whether the controller can confirm display.
6. **Agreement from the network administrator** on where the gateway computer may sit (for example a PC that can join the board's hotspot, or the campus network if the board is on it).

## Decision rules

* If the vendor provides a documented SDK or API, mark the integration method *Documented SDK / network API* with the document link. Once the profile shows **Ready for adapter development**, a controller adapter can be written by following `gateway-agent/src/adapters/VENDOR_ADAPTER_GUIDE.md`, and then tested on the board under supervision.
* If the only way to update the board is the LedArt Lite app or a USB stick, **automatic sending is not possible**. CampusConnect stays the place where announcements are written and approved, with a manual step to enter them in the app. Alternatively, the college can choose a controller that has a documented interface.
* No reverse-engineering of the app's traffic, guessed commands, password guessing or network scanning. These were explicitly out of scope and remain so.
