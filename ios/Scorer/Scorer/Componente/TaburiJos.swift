import SwiftUI

extension View {
    /// Pe iPad, bara de taburi stă jos, plutitoare, din sticlă (liquid glass),
    /// ca pe telefon. Implicit iPadOS o pune sus, ca un rând de text lângă ceas.
    ///
    /// Bara își alege forma după lățime: pe lățime „compactă” e cea de jos.
    /// Doar `TabView` primește lățimea compactă; conținutul fiecărui tab o
    /// primește înapoi pe cea reală (`latimeReala`), ca ecranele să se așeze
    /// în continuare pe tot spațiul iPad-ului.
    func taburiJos() -> some View {
        environment(\.horizontalSizeClass, .compact)
    }

    /// Lățimea adevărată a ecranului, pentru conținutul unui tab pus în
    /// `taburiJos()`.
    func latimeReala(_ clasa: UserInterfaceSizeClass?) -> some View {
        environment(\.horizontalSizeClass, clasa)
    }
}
