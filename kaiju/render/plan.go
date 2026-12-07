// Package render turns authoritative match records into presentation plans:
// a timeline of keyframes a renderer (Kaiju scene, browser, replay viewer)
// can animate without knowing any game rules. It works by replaying the
// journal against a live Session server and JSON-diffing consecutive states.
package render

import (
	"encoding/json"
	"fmt"
	"sort"

	"github.com/countBreadedDice/board_game_props_svg/kaiju/session"
)

type Change struct {
	Op    string `json:"op"` // add | remove | replace
	Path  string `json:"path"`
	Value any    `json:"value,omitempty"`
	Old   any    `json:"old,omitempty"`
}

type Keyframe struct {
	Seq     int               `json:"seq"`
	Seat    int               `json:"seat"`
	Action  map[string]any    `json:"action"`
	Changes []Change          `json:"changes"`
	Over    bool              `json:"over"`
	Winner  *int              `json:"winner,omitempty"`
}

type Plan struct {
	Rules  string          `json:"rules"`
	Seed   string          `json:"seed"`
	Setup  json.RawMessage `json:"setup"`
	Frames []Keyframe      `json:"frames"`
}

// Build plays rules vs bots from seed to completion and produces the plan.
func Build(nodeBin, serverPath, rules, seed string, players []string) (*Plan, error) {
	c, err := session.Spawn(nodeBin, serverPath)
	if err != nil {
		return nil, err
	}
	defer c.Close()

	resp, err := c.New(rules, seed, players)
	if err != nil {
		return nil, err
	}
	plan := &Plan{Rules: rules, Seed: seed, Setup: resp.State}
	prev := decode(resp.State)

	for !resp.Over {
		acted, r2, err := c.Bot()
		if err != nil {
			return nil, fmt.Errorf("bot step: %w", err)
		}
		if !acted {
			return nil, fmt.Errorf("bot stalled at journal %d (no legal bot move)", len(plan.Frames))
		}
		next := decode(r2.State)
		plan.Frames = append(plan.Frames, Keyframe{
			Seq: len(plan.Frames), Seat: r2.Seat, Action: nil,
			Changes: Diff(prev, next), Over: r2.Over, Winner: r2.Winner,
		})
		// recover the action for this journal entry from the record at the end
		prev = next
		resp = r2
	}

	rec, _, err := c.Record()
	if err != nil {
		return nil, err
	}
	var record struct {
		Journal []struct {
			Seq    int            `json:"seq"`
			Seat   int            `json:"seat"`
			Action map[string]any `json:"action"`
		} `json:"journal"`
	}
	if err := json.Unmarshal(rec, &record); err != nil {
		return nil, err
	}
	for i := range plan.Frames {
		if i < len(record.Journal) {
			plan.Frames[i].Seq = record.Journal[i].Seq
			plan.Frames[i].Seat = record.Journal[i].Seat
			plan.Frames[i].Action = record.Journal[i].Action
		}
	}
	return plan, nil
}

func decode(raw json.RawMessage) map[string]any {
	var m map[string]any
	json.Unmarshal(raw, &m) // server states are plain JSON
	return m
}

// Diff produces a rules-agnostic change list between two decoded states.
func Diff(a, b any) []Change { return diff("", a, b) }

func diff(path string, a, b any) []Change {
	am, aOK := a.(map[string]any)
	bm, bOK := b.(map[string]any)
	if aOK && bOK {
		var out []Change
		keys := map[string]bool{}
		for k := range am {
			keys[k] = true
		}
		for k := range bm {
			keys[k] = true
		}
		var sorted []string
		for k := range keys {
			sorted = append(sorted, k)
		}
		sort.Strings(sorted)
		for _, k := range sorted {
			av, aHas := am[k]
			bv, bHas := bm[k]
			p := path + "." + k
			if path == "" {
				p = k
			}
			switch {
			case !aHas:
				out = append(out, Change{Op: "add", Path: p, Value: bv})
			case !bHas:
				out = append(out, Change{Op: "remove", Path: p, Value: av})
			default:
				out = append(out, diff(p, av, bv)...)
			}
		}
		return out
	}

	aa, aArr := a.([]any)
	bb, bArr := b.([]any)
	if aArr && bArr {
		if len(aa) == len(bb) {
			var out []Change
			for i := 0; i < len(aa); i++ {
				out = append(out, diff(fmt.Sprintf("%s[%d]", path, i), aa[i], bb[i])...)
			}
			return out
		}
		if allPrimitive(aa) && allPrimitive(bb) {
			return bagDiff(path, aa, bb)
		}
		return []Change{{Op: "replace", Path: path, Old: aa, Value: bb}}
	}

	if !equalJSON(a, b) {
		return []Change{{Op: "replace", Path: path, Old: a, Value: b}}
	}
	return nil
}

func allPrimitive(arr []any) bool {
	for _, v := range arr {
		switch v.(type) {
		case map[string]any, []any:
			return false
		}
	}
	return true
}

func bagDiff(path string, a, b []any) []Change {
	count := func(arr []any) map[string]int {
		m := map[string]int{}
		for _, v := range arr {
			m[key(v)]++
		}
		return m
	}
	ca, cb := count(a), count(b)
	var out []Change
	for k, n := range ca {
		if d := n - cb[k]; d > 0 {
			out = append(out, Change{Op: "remove", Path: path + "[]", Value: unkey(k)})
		}
	}
	for k, n := range cb {
		if d := n - ca[k]; d > 0 {
			out = append(out, Change{Op: "add", Path: path + "[]", Value: unkey(k)})
		}
	}
	sort.Slice(out, func(i, j int) bool { return fmt.Sprint(out[i].Value) < fmt.Sprint(out[j].Value) })
	return out
}

func key(v any) string   { b, _ := json.Marshal(v); return string(b) }
func unkey(k string) any { var v any; json.Unmarshal([]byte(k), &v); return v }

func equalJSON(a, b any) bool {
	ka, kb := key(a), key(b)
	return ka == kb
}
