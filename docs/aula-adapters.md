# AULA hardware adapters

Compared Swordry 1.1.9 (`aa1fe97`) with 1.2.0 (`f29bbae`). The Sonix packet encoders survived the upgrade. The new dispatcher blocked operations whose original implementation had no restorable hardware read. F75 already had a separate BYCOMBO4 transport. Its matrix encoder rebuilt both layers from base defaults, and a matrix write could change a binding before its shared macro pool was updated.

| Device and link | Path available in Swordry | Limitation |
| --- | --- | --- |
| F75 wired, ANSI, identity `03 00 00 00 00 CD` | Base/Fn keyboard shortcuts, media and normal mouse buttons. Per-key RGB. Restore bindings modified since this connection. | Fn, Right Ctrl and F1–F12 remain protected. The alternate E1 identity, complete macro pool, per-key brightness and factory reset are outside the new write paths. |
| S75 Pro | Existing live RGB reads and streaming. Clock command acknowledgement. | F5 reads displayed LEDs. It cannot recover an inactive custom preset, the selected effect/configuration, mappings, macros or TFT data. |
| F75 Max | Clock exchange on MI_03/FF13:01. MI_02/FF68:61 is the separate TFT endpoint. | The screen-write protocol returns pacing responses. Existing keymap/macro and media persistence cannot be recovered from those responses. |
| L99 | Manual clock exchange with commit and session close. | GIF storage uses the touchscreen USB serial channel. The keyboard HID settings endpoint and the screen are independently addressed. The clock payload can clear displayed monitor/weather readings. |

## Manual TFT replacement (1.3.3)

Only S75 Pro (135 × 240) and F75 Max (128 × 128) over USB accept manual slot 1 replacement. Max requires the session unlock. The main process validates RGB565 frames and requests explicit confirmation. Cancel leaves the device and local selection history untouched. The previous image cannot be read back or rolled back. Completion means the transfer finished, not that persistence was verified. Check the physical display. No automatic startup upload or L99 HID upload is allowed.

## Backup and rollback

The F75 driver validates the endpoint, identity, reply headers and applicable signatures. Each change preserves unrelated positions and reads the complete affected banks. Backups under `userData/backups/hardware/f75-*` contain raw bytes and a separate SHA-256 file. Verify the pair before recovery. The backup name gives the record order: `base-fn-restore` is two 512-byte banks, `palette-config` is 512 + 128 bytes, `per-key` is 378 + 128 bytes. Individual layer and config backups contain one bank. Backups may include the keyboard's stored bindings.

Under the device lock, Swordry checks the baseline again, writes changed banks and reads them back in full. On failure it reads every affected bank before restoring any changed bank. If the keyboard disconnects or restoration cannot be verified, the result is `UNKNOWN`, the backup is retained and further writes on that connection stop. The on-page restore action covers bindings tracked since connection and leaves profile drafts available. It does not send a hardware factory-reset command. Testing an exact readback after power cycling still requires the matching hardware.

## Research and alternatives

- F75 wired config/RGB and matrix evidence: [aula-f75-hub @ f398da6](https://github.com/bakiakyol/aula-f75-hub/blob/f398da6c79f0a908634a2a2043081cb525f09ced/docs/protocol.md), [Aula Studio @ f27dd54](https://github.com/Dahuum/aula-studio/blob/f27dd540b10c7d327d7dfe016147682c31d4fe8d/docs/PROTOCOL.md), [wired macro format and research](https://github.com/Dahuum/aula-studio/blob/f27dd540b10c7d327d7dfe016147682c31d4fe8d/docs/MACRO_FORMAT.md). The hub has a factory backup for its radio implementation and a different matrix transfer length. Its profile and macro-pool dumps are not a factory image for the wired adapter. The documented generic 85 query does not establish the writable pool capacity or prove that a complete pool can be recovered.
- S75 Pro [Lumen75 @ 85dc9f8](https://github.com/whiskey00/lumen75/tree/85dc9f8e0bdac8716a74ba7b434179208eb6945c/src-tauri/src/s75) confirms writes and a USB LED query. Its host cache cannot recover data from earlier software. A visual read of a static effect could verify the visible output, but cannot restore the saved effect and its full settings.
- F75 Max [F75_Initializer @ cbead33](https://github.com/Ghost-CR/F75_Initializer/blob/cbead3388557adb9564d01f4126a89d8551f90ce/PROTOCOL_REFERENCE.md) separates screen output from clock/config responses. Replaying an exported GIF or choosing another slot cannot protect an unknown existing slot. The model-specific USB clock payload uses the captured time fields and validates the echo and commit ACK. Clock acknowledgement confirms the transfer, with the displayed time checked visually.
- L99 [Aula_L99_Linux @ 52d5224](https://github.com/gavindi/Aula_L99_Linux/tree/52d52240187a77388d6a2cfe6fe99fbb54ed6a89/tools) supplies separate HID and serial implementations. Its animation limit is constrained by adjacent panel data. An upload checksum validates transmission, while preserving prior GIF/background data still requires a documented slot reader or an immutable source known to match the keyboard. The published flash/update work is outside this adapter.

Offline tests cover transaction failure, checksums, packet framing and RTC acknowledgements. Windows enumeration confirmed the S75 Pro control and screen collections. Physical writes were not performed.
