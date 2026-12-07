// headless — plays a real match against the authoritative session server and
// emits the render plan JSON. This is the full non-visual pipeline:
// Go client → Node Session (authority) → deterministic replay → keyframe plan.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"github.com/countBreadedDice/board_game_props_svg/kaiju/render"
)

func main() {
	seed := flag.String("seed", "kaiju-demo", "match seed (authoritative RNG source)")
	rules := flag.String("rules", "ember-duel", "rules module name")
	out := flag.String("out", "", "output path (default <repo>/kaiju/out/plan-<seed>.json)")
	flag.Parse()

	wd, _ := os.Getwd()
	root := wd
	if filepath.Base(root) == "kaiju" {
		root = filepath.Dir(root)
	}
	if *out == "" {
		*out = filepath.Join(root, "kaiju", "out", "plan-"+*seed+".json")
	}

	plan, err := render.Build("node", filepath.Join(root, "kit", "session-server.mjs"), *rules, *seed, []string{"Red", "Blue"})
	if err != nil {
		fmt.Fprintln(os.Stderr, "plan build failed:", err)
		os.Exit(1)
	}

	os.MkdirAll(filepath.Dir(*out), 0o755)
	f, err := os.Create(*out)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer f.Close()
	enc := json.NewEncoder(f)
	enc.SetIndent("", "  ")
	enc.Encode(plan)

	winner := "none"
	if len(plan.Frames) > 0 && plan.Frames[len(plan.Frames)-1].Winner != nil {
		winner = fmt.Sprintf("seat %d", *plan.Frames[len(plan.Frames)-1].Winner)
	}
	fmt.Printf("plan: %d keyframes, winner=%s -> %s\n", len(plan.Frames), winner, *out)
}
