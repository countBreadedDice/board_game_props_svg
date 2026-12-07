package session

import (
	"os"
	"path/filepath"
	"testing"
)

func repoRoot(t *testing.T) string {
	t.Helper()
	wd, _ := os.Getwd() // kaiju/session
	root := filepath.Dir(filepath.Dir(wd))
	if _, err := os.Stat(filepath.Join(root, "kit", "session-server.mjs")); err != nil {
		t.Skip("session-server.mjs not found relative to test cwd")
	}
	return root
}

func TestSpawnAndPlayEmber(t *testing.T) {
	root := repoRoot(t)
	c, err := Spawn("node", filepath.Join(root, "kit", "session-server.mjs"))
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()

	if _, err := c.New("ember-duel", "go-test", []string{"Red", "Blue"}); err != nil {
		t.Fatal(err)
	}
	resp, err := c.Run()
	if err != nil {
		t.Fatal(err)
	}
	if !resp.Over {
		t.Fatal("run() did not finish the match")
	}
	if resp.Winner == nil {
		t.Fatal("no winner")
	}

	rec, _, err := c.Record()
	if err != nil {
		t.Fatal(err)
	}
	// replay through a second client: state must be identical
	c2, err := Spawn("node", filepath.Join(root, "kit", "session-server.mjs"))
	if err != nil {
		t.Fatal(err)
	}
	defer c2.Close()
	rp, err := c2.Replay(rec, "ember-duel")
	if err != nil {
		t.Fatal(err)
	}
	if string(rp.State) != string(resp.State) {
		t.Fatalf("replay state diverged\nA: %s\nB: %s", resp.State, rp.State)
	}
}

func TestUnknownRulesError(t *testing.T) {
	root := repoRoot(t)
	c, err := Spawn("node", filepath.Join(root, "kit", "session-server.mjs"))
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	if _, err := c.New("no-such-game", "x", nil); err == nil {
		t.Fatal("expected error for unknown rules")
	}
}
