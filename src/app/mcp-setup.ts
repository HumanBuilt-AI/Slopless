export function mcpEndpoint(origin: string, hosted: boolean) {
  return hosted ? 'https://slopless.humanbuiltai.work/mcp' : origin + '/mcp'
}

export function antigravityCommand(endpoint: string) {
  return 'agy mcp add --type http slopless_cloud ' + endpoint
}

// Codex has no option for a fixed key, so this adds the entry to its config file. Removing the old
// entry first keeps the file valid when the command runs twice.
export function codexKeyCommand(endpoint: string, key: string) {
  return (
    'codex mcp remove slopless_cloud && printf \'\\n[mcp_servers.slopless_cloud]\\nurl = "' +
    endpoint +
    '"\\nhttp_headers = { Authorization = "Bearer ' +
    key +
    '" }\\n\' >> ~/.codex/config.toml'
  )
}

// The Antigravity app has no command of its own, so this edits the settings file it shares with the
// CLI. macOS includes Perl and its JSON module. Other servers are kept, an earlier Slopless entry
// is replaced, and a file that can't be read is left as it was.
export function antigravityKeyCommand(endpoint: string, key: string) {
  return (
    "perl -MJSON::PP -MFile::Path=make_path -e '" +
    [
      '$u="' + endpoint + '"',
      '$d="$ENV{HOME}/.gemini/config"',
      '$f="$d/mcp_config.json"',
      '$j=JSON::PP->new->utf8->pretty->canonical',
      '$c={}',
      'if(-s $f){open $i,"<",$f or die $!; local $/; $c=eval{$j->decode(<$i>)} or die "Your Antigravity settings file has a typo, so nothing was changed.\\n"}',
      '$s=$c->{mcpServers}||={}',
      'for(keys %$s){delete $s->{$_} if ($s->{$_}{serverUrl}||"") eq $u}',
      '$s->{slopless_cloud}={serverUrl=>$u,headers=>{Authorization=>"Bearer ' + key + '"}}',
      '$t=$j->encode($c)',
      'make_path($d)',
      'open $o,">",$f or die $!',
      'print $o $t',
      'close $o or die $!',
      'print "Added slopless_cloud to Antigravity.\\n"',
    ].join('; ') +
    "'"
  )
}
