package render

import (
	"encoding/json"
	"fmt"
	"testing"
)

func m(s string) map[string]any {
	var v map[string]any
	json.Unmarshal([]byte(s), &v)
	return v
}

func TestDiffObjectsAndArrays(t *testing.T) {
	before := m(`{"hands":[[8,3],[6,1]],"table":[null,null],"tricks":[0,0],"taunts":0,"lastTrickWinner":null}`)
	after := m(`{"hands":[[3],[6,1]],"table":[8,null],"tricks":[0,0],"taunts":0,"lastTrickWinner":null}`)

	got := Diff(before, after)
	haveRemove8 := false
	havePlace8 := false
	for _, c := range got {
		if c.Op == "remove" && c.Path == "hands[0][]" && fmt.Sprint(c.Value) == "8" {
			haveRemove8 = true
		}
		if c.Op == "replace" && c.Path == "table[0]" && fmt.Sprint(c.Value) == "8" {
			havePlace8 = true
		}
	}
	if !haveRemove8 {
		t.Fatalf("missing bag-remove of 8 from hands[0]: %+v", got)
	}
	if !havePlace8 {
		t.Fatalf("missing table[0] placement: %+v", got)
	}
}

func TestDiffScalarReplace(t *testing.T) {
	before := m(`{"taunts":0,"lastTrickWinner":null}`)
	after := m(`{"taunts":3,"lastTrickWinner":1}`)
	got := Diff(before, after)
	if len(got) != 2 {
		t.Fatalf("expected 2 changes, got %+v", got)
	}
	for _, c := range got {
		if c.Op != "replace" {
			t.Fatalf("expected replace, got %+v", c)
		}
	}
}
