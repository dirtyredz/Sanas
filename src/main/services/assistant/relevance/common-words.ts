// Words that say nothing about WHICH material an exchange concerns: function words, common
// English and meeting chatter. The relevance gates (lexical-gate.ts, past-meeting-gate.ts) ignore them.
export const COMMON_WORDS: ReadonlySet<string> = new Set(
  `
a about above across actually after again against ago ahead all almost along already also although always am among an and
another any anybody anyone anything anyway anywhere are area areas aren around as ask asked asking at away back
bad basically be became because become been before behind being below best better between big bit both bring
brought but by call called came can cannot case cases certain change changes check clear come comes coming could
couldn current currently day days decide did didn different do does doesn doing done don down during each early
easy either else end enough even ever every everybody everyone everything example except fact far feel few find
fine first follow following for found from full further gave get gets getting give given gives go goes going gone
good got great guess had hand happen happened happens hard has hasn have haven having he hear heard hello help her
here hers herself hey him himself his hold how however idea ideas if important in include including instead into
is isn issue issues it its itself just keep kind know known large last later least less let lets like likely
little long look looking looks lot lots made main make makes making many may maybe me mean means meant might mind
more most much must my myself name need needed needs never new next nice no none nor not nothing now number of off
often oh okay old on once one ones only onto open or order other others otherwise our ours ourselves out over own
part parts people per perhaps place point points possible pretty probably problem problems put question questions
quite rather re really reason right said same saw say saying says second see seem seems seen set several shall she
should show side since small so some somebody someone something sometimes somewhere soon sorry sort start started
still stuff such sure take taken talk talked talking tell than thank thanks that the their theirs them themselves
then there these they thing things think thinking third this those though thought three through thus time times to
today together told too took top toward towards tried try trying turn two under understand until up upon us use
used uses using usually very via want wanted wants was wasn way ways we week well went were weren what whatever
when where whether which while who whole whom whose why will with within without won wonder word words work worked
working works would wouldn yeah year years yes yet you your yours yourself yourselves
afternoon morning everybody guys folks hi hmm uh um yep nope alright ok sounds sound thing able across
already answer answers awesome correct definitely discuss discussed exactly explain describe agenda meeting
meetings minute minutes moment quick quickly real share shared stay update updates wait walk week weeks
`
    .split(/\s+/)
    .filter(Boolean),
)
