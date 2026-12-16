import Foundation
import AuthenticationServices
import CryptoKit
import UIKit
import AmrDailyCore

/// Work email (Microsoft Graph) and Gmail use public OAuth clients with PKCE: no client secret exists.
/// A client ID is configured per build in Config/Local.xcconfig; without one the connection stays off.
/// Scope is read-only. Amr Daily never sends, deletes or changes mail.
enum MailService: String {
    case graph, gmail

    var clientID: String {
        let key = self == .graph ? "AmrGraphClientID" : "AmrGoogleClientID"
        return (Bundle.main.object(forInfoDictionaryKey: key) as? String)?.trimmingCharacters(in: .whitespaces) ?? ""
    }
    var isConfigured: Bool { !clientID.isEmpty }
    var keychainAccount: String { "mail.\(rawValue)" }

    var authorizeURL: URL {
        self == .graph ? URL(string: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize")!
                       : URL(string: "https://accounts.google.com/o/oauth2/v2/auth")!
    }
    var tokenURL: URL {
        self == .graph ? URL(string: "https://login.microsoftonline.com/common/oauth2/v2.0/token")!
                       : URL(string: "https://oauth2.googleapis.com/token")!
    }
    var scopes: String {
        self == .graph ? "offline_access Mail.Read" : "https://www.googleapis.com/auth/gmail.metadata"
    }
    var redirectScheme: String {
        switch self {
        case .graph: return "msauth.\(Bundle.main.bundleIdentifier ?? "amrdaily")"
        case .gmail: return "com.googleusercontent.apps.\(clientID.replacingOccurrences(of: ".apps.googleusercontent.com", with: ""))"
        }
    }
    var redirectURI: String { self == .graph ? "\(redirectScheme)://auth" : "\(redirectScheme):/oauth2redirect" }
}

struct TokenSet: Codable {
    var accessToken: String
    var refreshToken: String?
    var expiresAt: Date
}

@MainActor
final class OAuthPKCE: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let shared = OAuthPKCE()
    private var session: ASWebAuthenticationSession?

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? ASPresentationAnchor()
    }

    func authorize(_ service: MailService) async throws {
        guard service.isConfigured else { throw ProviderFailure.needsBackend }
        let verifier = Self.randomURLSafe(64)
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64URL
        let state = Self.randomURLSafe(24)
        var c = URLComponents(url: service.authorizeURL, resolvingAgainstBaseURL: false)!
        c.queryItems = [
            .init(name: "client_id", value: service.clientID), .init(name: "response_type", value: "code"),
            .init(name: "redirect_uri", value: service.redirectURI), .init(name: "scope", value: service.scopes),
            .init(name: "code_challenge", value: challenge), .init(name: "code_challenge_method", value: "S256"),
            .init(name: "state", value: state), .init(name: "prompt", value: "select_account"),
        ]
        let callback: URL = try await withCheckedThrowingContinuation { cont in
            let s = ASWebAuthenticationSession(url: c.url!, callbackURLScheme: service.redirectScheme) { url, error in
                if let url { cont.resume(returning: url) } else { cont.resume(throwing: error ?? ProviderFailure.denied) }
            }
            s.presentationContextProvider = self
            s.prefersEphemeralWebBrowserSession = true
            session = s
            s.start()
        }
        let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
        guard items.first(where: { $0.name == "state" })?.value == state,
              let code = items.first(where: { $0.name == "code" })?.value else { throw ProviderFailure.denied }
        let tokens = try await Self.tokenRequest(service, form: ["grant_type": "authorization_code", "code": code,
                                                                 "redirect_uri": service.redirectURI, "code_verifier": verifier])
        Keychain.set(try JSONEncoder().encode(tokens), for: service.keychainAccount)
    }

    nonisolated static func accessToken(_ service: MailService) async throws -> String {
        guard let data = Keychain.get(service.keychainAccount), var tokens = try? JSONDecoder().decode(TokenSet.self, from: data) else { throw ProviderFailure.revoked }
        if tokens.expiresAt > Date().addingTimeInterval(60) { return tokens.accessToken }
        guard let refresh = tokens.refreshToken else { throw ProviderFailure.revoked }
        var refreshed = try await tokenRequest(service, form: ["grant_type": "refresh_token", "refresh_token": refresh])
        if refreshed.refreshToken == nil { refreshed.refreshToken = refresh }
        tokens = refreshed
        Keychain.set(try JSONEncoder().encode(tokens), for: service.keychainAccount)
        return tokens.accessToken
    }

    nonisolated private static func tokenRequest(_ service: MailService, form: [String: String]) async throws -> TokenSet {
        var req = URLRequest(url: service.tokenURL)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var all = form; all["client_id"] = service.clientID
        if service == .graph { all["scope"] = service.scopes }
        req.httpBody = all.map { "\($0.key)=\($0.value.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")" }.joined(separator: "&").data(using: .utf8)
        let (data, response) = try await URLSession.shared.data(for: req)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let access = json["access_token"] as? String else { throw ProviderFailure.revoked }
        let expires = (json["expires_in"] as? Double) ?? Double(json["expires_in"] as? Int ?? 3600)
        return TokenSet(accessToken: access, refreshToken: json["refresh_token"] as? String, expiresAt: Date().addingTimeInterval(expires))
    }

    nonisolated static func randomURLSafe(_ count: Int) -> String {
        var bytes = [UInt8](repeating: 0, count: count)
        _ = SecRandomCopyBytes(kSecRandomDefault, count, &bytes)
        return Data(bytes).base64URL
    }
}

extension Data {
    var base64URL: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

/// Reads flagged (Outlook) or starred (Gmail) messages as follow-up proposals. Subjects only; no bodies are stored.
struct MailProvider: SourceProvider {
    let service: MailService
    var kind: ConnectionKind { service == .graph ? .outlookMail : .gmail }

    func fetch(since: Date?, window: TimeSpan) async throws -> ProviderBatch {
        guard service.isConfigured else { throw ProviderFailure.needsBackend }
        let token = try await OAuthPKCE.accessToken(service)
        var signals: [IncomingSignal] = []
        if service == .graph {
            var c = URLComponents(string: "https://graph.microsoft.com/v1.0/me/messages")!
            c.queryItems = [.init(name: "$filter", value: "flag/flagStatus eq 'flagged'"), .init(name: "$select", value: "subject,webLink,receivedDateTime"), .init(name: "$top", value: "25")]
            let json = try await get(c.url!, token: token)
            for m in (json["value"] as? [[String: Any]] ?? []) {
                signals.append(IncomingSignal(kind: .email, appName: "Work email", title: m["subject"] as? String, receivedAt: Date(), sourceLink: m["webLink"] as? String))
            }
        } else {
            var c = URLComponents(string: "https://gmail.googleapis.com/gmail/v1/users/me/messages")!
            c.queryItems = [.init(name: "q", value: "is:starred newer_than:14d"), .init(name: "maxResults", value: "20")]
            let list = try await get(c.url!, token: token)
            for m in (list["messages"] as? [[String: Any]] ?? []).prefix(20) {
                guard let id = m["id"] as? String else { continue }
                var d = URLComponents(string: "https://gmail.googleapis.com/gmail/v1/users/me/messages/\(id)")!
                d.queryItems = [.init(name: "format", value: "metadata"), .init(name: "metadataHeaders", value: "Subject")]
                let msg = try await get(d.url!, token: token)
                let headers = (msg["payload"] as? [String: Any])?["headers"] as? [[String: Any]] ?? []
                let subject = headers.first { ($0["name"] as? String) == "Subject" }?["value"] as? String
                signals.append(IncomingSignal(kind: .email, appName: "Gmail", title: subject, receivedAt: Date(), sourceLink: "https://mail.google.com/mail/u/0/#all/\(id)"))
            }
        }
        return ProviderBatch(kind: kind, emails: signals, complete: false, window: window)
    }

    private func get(_ url: URL, token: String) async throws -> [String: Any] {
        var req = URLRequest(url: url)
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let (data, response) = try await URLSession.shared.data(for: req)
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        if code == 401 || code == 403 { throw ProviderFailure.revoked }
        guard code == 200 else { throw ProviderFailure.network("HTTP \(code)") }
        return (try JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    }
}
