# GP01 physical play check

Candidate: `5908f3d64ff9845830af61f3ca8f4adf2386d603`, draft PR #1.
Use the candidate build, not the unchanged public site or the older single-file Afterlight game.

## Open the candidate

Extract `night-chopper-gp01-review-build.zip`, enter `night-chopper-build`, run
`python3 -m http.server 8080 --bind 127.0.0.1`, then open http://localhost:8080/.
On Windows with the Python launcher, use `py -m http.server 8080 --bind 127.0.0.1`.
Use a fresh browser profile so this review does not alter your existing campaign.
Stop the local server with Ctrl+C. No deployment or personal save migration is needed.

A physical phone must access this same candidate through an approved reachable
preview. The workstation's localhost address does not route to a separate phone.
Do not use the public site's older build to sign off this candidate. No new public
hosting, firewall rule, or network exposure is part of this verification.

## One acceptance session, about 10 minutes per device

Record device, browser/version, screen size, quality setting and whether the game
reports compatibility mode. Record PASS, FAIL or NOT TESTED for each observation.

1. Launch with the physical mouse/keyboard or touchscreen. Check both Niko and
   Kyrie, helicopter and airplane. Aircraft should have the detailed GP01 models;
   rotors/propellers should animate without detaching or visibly jumping.
2. Helicopter: WASD/arrows move, mouse aims, click/Space fires, E/right-click
   launches a rocket, Shift boosts, Q activates the emergency shield. Confirm
   release stops each held action. Airplane: A/D bank and W/S change speed.
3. On a real touchscreen, steer while holding FIRE. Add SHIELD or ROCKET with
   another finger. Release all fingers, then pause/resume. Verify no stuck input,
   stolen joystick, unwanted scrolling or inaccessible buttons. Rotate the device
   and repeat. Check landscape and portrait.
4. With normal device volume, listen for engine, shots, rocket, shield, rescue
   feedback and music. Mute must silence the game; unmute must restore it. Pause,
   background/return, and resume should not leave stuck or doubled sounds. Assess
   loudness and distortion with both speaker and headphones if available.
5. Play for ten minutes. Observe late-session stutters, heat, freezes, input lag,
   unreadable rescue markers or excessive glare/shadows. Compare High and
   Performance. The workstation benchmark does not establish mobile performance.
6. Return to the menu and reload. Confirm selected pilot/craft and earned progress
   remain. Review the saved WebGL environment screenshots for Snow, Rain and Fire;
   those fixture screenshots do not substitute for play on this device.

Acceptance record:

| Field | Result |
| --- | --- |
| Device and browser | NOT TESTED |
| Physical keyboard/mouse | NOT TESTED |
| Physical simultaneous touch / rotation | NOT TESTED |
| Audible sound / mute / interruptions | NOT TESTED |
| Ten-minute comfort and frame stability | NOT TESTED |
| Visual and gameplay acceptance | Dan's review pending |

## Feature scope

Q and the SHIELD touch button are present. The current v6 upgrade list contains
armor, cannons, engine and rockets. **The previously requested Bomb Bay upgrade
and building demolition are absent from this candidate.** Enemy bombers do not
provide that player feature. This verification does not change campaign behavior.

## Rollback and release boundary

These checks do not authorize merge or deployment. Close the disposable profile
and stop the local server to end the review; the existing public game stays intact.
To compare original v6, use imported baseline `d45e4e1830c8f9cb27b3289ce5456389f895b7e3`
in a separate checkout. Do not reset main or overwrite existing saves.
