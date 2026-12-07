// Package session is the Go client for the authoritative Session kernel
// (kit/session-server.mjs). One JSON object per line, request/response over
// stdio. The rule is absolute: presentation is disposable, the log is the game.
package session

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
)

type Response struct {
	ID      int             `json:"id"`
	OK      bool            `json:"ok"`
	Error   string          `json:"error,omitempty"`
	State   json.RawMessage `json:"state,omitempty"`
	Seat    int             `json:"seat"`
	Over    bool            `json:"over"`
	Winner  *int            `json:"winner"`
	Journal int             `json:"journal"`
	Acted   *bool           `json:"acted,omitempty"`
	Record  json.RawMessage `json:"record,omitempty"`
}

type Client struct {
	proc *exec.Cmd
	in   io.WriteCloser
	out  *bufio.Scanner
	id   int
}

// ResolveServer walks up from dir looking for kit/session-server.mjs (repo root marker).
func ResolveServer(dir string) (string, error) {
	for d := dir; ; {
		p := filepath.Join(d, "kit", "session-server.mjs")
		if _, err := os.Stat(p); err == nil {
			return p, nil
		}
		// also when invoked from inside kaiju/ (walk two up equivalent: keep simple)
		up := filepath.Dir(d)
		if up == d {
			return "", errors.New("session-server.mjs not found; set BGP_SESSION_SERVER or run from the repo")
		}
		d = up
	}
}

// Spawn starts `nodeBin serverPath` and returns a connected client.
// nodeBin "" defaults to "node".
func Spawn(nodeBin, serverPath string) (*Client, error) {
	if nodeBin == "" {
		nodeBin = "node"
	}
	if serverPath == "" {
		wd, _ := os.Getwd()
		p, e := ResolveServer(wd)
		if e != nil {
			p, e = ResolveServer(filepath.Dir(wd)) // run from kaiju/
		}
		if e != nil {
			return nil, e
		}
		serverPath = p
	}
	cmd := exec.Command(nodeBin, serverPath)
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	cmd.Stderr = os.Stderr
	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("spawn session server: %w", err)
	}
	return &Client{proc: cmd, in: stdin, out: bufio.NewScanner(stdout)}, nil
}

func (c *Client) call(method string, params map[string]any) (*Response, error) {
	c.id++
	req := map[string]any{"id": c.id, "cmd": method}
	for k, v := range params {
		req[k] = v
	}
	b, err := json.Marshal(req)
	if err != nil {
		return nil, err
	}
	if _, err := c.in.Write(append(b, '\n')); err != nil {
		return nil, err
	}
	if !c.out.Scan() {
		return nil, io.ErrUnexpectedEOF
	}
	var resp Response
	if err := json.Unmarshal(c.out.Bytes(), &resp); err != nil {
		return nil, fmt.Errorf("bad server response %q: %w", c.out.Text(), err)
	}
	if !resp.OK {
		return &resp, errors.New(resp.Error)
	}
	return &resp, nil
}

func (c *Client) New(rules, seed string, players []string) (*Response, error) {
	return c.call("new", map[string]any{"rules": rules, "seed": seed, "players": players})
}

func (c *Client) Act(action map[string]any) (*Response, error) {
	return c.call("act", map[string]any{"action": action})
}

// Bot acts for the current seat; ok=false means the seat has no bot move.
func (c *Client) Bot() (ok bool, resp *Response, err error) {
	resp, err = c.call("bot", nil)
	if err != nil {
		return false, resp, err
	}
	return resp.Acted != nil && *resp.Acted, resp, nil
}

func (c *Client) Run() (*Response, error)     { return c.call("run", nil) }
func (c *Client) State() (*Response, error)   { return c.call("state", nil) }
func (c *Client) Record() (json.RawMessage, *Response, error) {
	resp, err := c.call("record", nil)
	if err != nil {
		return nil, resp, err
	}
	return resp.Record, resp, nil
}
func (c *Client) Replay(record json.RawMessage, rules string) (*Response, error) {
	return c.call("replay", map[string]any{"record": json.RawMessage(record), "rules": rules})
}

func (c *Client) Close() error {
	c.in.Close()
	return c.proc.Wait()
}
