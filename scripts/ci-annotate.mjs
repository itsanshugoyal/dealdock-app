/** Put a gate's failure on the GitHub run page, where it can be read without opening the job's log. Gates only ever hold made-up data. */
export function annotateFailure(title, detail) {
  if (process.env.GITHUB_ACTIONS !== 'true') return;
  // eslint-disable-next-line no-control-regex
  const plain = String(detail).replace(/\u001b\[[0-9;]*m/g, '').slice(-4000);
  console.log(`::error title=${title}::${plain.replaceAll('%', '%25').replaceAll('\r', '').replaceAll('\n', '%0A')}`);
}
