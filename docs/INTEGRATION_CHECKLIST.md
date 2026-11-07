# Graphics integration checklist

1. Recover and identify the complete current campaign source, published/source revision, dependencies, tests and source-local instructions. Keep the raw runtime snapshot unchanged. Do not substitute the old three-district game or unrelated standalone export.
2. Run the recovered campaign tests and capture the actual GPU-rendered baseline. Preserve save namespaces, migration/recovery and input behaviors.
3. Create a separate feature branch. Integrate one helicopter/airplane into Harbor Lights. Verify right-handed Y-up, nose -Z, model scale, rotor/propeller nodes and unchanged collision volumes.
4. Tune lighting, materials, camera follow and selected effects without obscuring rescues, targets or warning zones. Establish Harbor Lights as the visual benchmark.
5. Apply the art direction to snow, rain and fire. Preserve performance/reduced-effects modes. Measure frame time and draw calls on real target hardware.
6. Regress all ten maps, both aircraft, three difficulties, progressive unlocks/upgrades, pause/resume, backup/restore, boss-before-last-rescue gates and final level-ten ending.
7. Publish only against a named authorized target, after source/build/runtime validation and a known rollback build. This import does not add deployment automation.
