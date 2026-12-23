// Compare the ratings before either rating is updated. Rating uncertainty and
// account age must never affect competition points.
// Automatic puzzles aim about 300 points below the student, so that range earns full points;
// only puzzles far easier than the automatic ones earn less.
export function puzzleChallengePoints(studentRating: number, puzzleRating: number): number {
    const difference = puzzleRating - studentRating;
    if (difference < -700) return 0;
    if (difference < -500) return 5;
    if (difference <= 200) return 10;
    return 15;
}
